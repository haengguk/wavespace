package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.MemberProperties;
import io.github.haengguk.wavespace.dto.MemberPageResponseDto;
import io.github.haengguk.wavespace.dto.MemberResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.MemberSort;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.MemberBrowseRepository;
import io.github.haengguk.wavespace.repositories.MemberBrowseRepository.MemberRow;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.repositories.UserCount;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.repositories.UserRepository.UserGenre;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 회원 이름 검색과 회원 목록. 공개 목록이라 아이디를 긁어 가지 못하도록 횟수 제한을 조회 앞에서 확인.
// 한 페이지의 리뷰 수·팔로워 수·장르·팔로우 여부는 종류별로 쿼리 한 번씩
@Service
@Transactional(readOnly = true)
public class MemberService {

    public static final int DEFAULT_SEARCH_SIZE = 3;
    static final int MAX_SEARCH_SIZE = 10;
    public static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 50;
    static final int BIO_LENGTH = 80;
    static final int GENRE_COUNT = 2;
    // 아이디 규칙의 최대 길이. 더 긴 검색어는 어떤 아이디와도 맞지 않음
    static final int MAX_NAME_LENGTH = 20;

    private final MemberBrowseRepository memberBrowseRepository;
    private final UserRepository userRepository;
    private final ReviewRepository reviewRepository;
    private final FollowRepository followRepository;
    private final TasteMatchRepository tasteMatchRepository;
    private final RateLimiter rateLimiter;
    private final MemberProperties properties;
    private final Clock clock;

    public MemberService(MemberBrowseRepository memberBrowseRepository, UserRepository userRepository,
            ReviewRepository reviewRepository, FollowRepository followRepository,
            TasteMatchRepository tasteMatchRepository, RateLimiter rateLimiter, MemberProperties properties,
            Clock clock) {
        this.memberBrowseRepository = memberBrowseRepository;
        this.userRepository = userRepository;
        this.reviewRepository = reviewRepository;
        this.followRepository = followRepository;
        this.tasteMatchRepository = tasteMatchRepository;
        this.rateLimiter = rateLimiter;
        this.properties = properties;
        this.clock = clock;
    }

    public List<MemberResponseDto> search(String query, int size, Long viewerId, String clientIp) {
        rateLimiter.consume(RateLimitRule.USER_SEARCH_IP, clientIp);
        String name = normalizeName(query);
        if (name == null || name.codePointCount(0, name.length()) > MAX_NAME_LENGTH) {
            return List.of();
        }
        int limit = size < 1 ? DEFAULT_SEARCH_SIZE : Math.min(size, MAX_SEARCH_SIZE);
        return members(memberBrowseRepository.searchIds(name, limit), Map.of(), viewerId);
    }

    // 검색어가 있으면 정렬보다 이름 일치 순서가 먼저
    public MemberPageResponseDto getMembers(String sort, String query, int page, int size, Long viewerId,
            String clientIp) {
        rateLimiter.consume(RateLimitRule.USER_SEARCH_IP, clientIp);
        MemberSort memberSort = parseSort(sort);
        // 공개 목록 경로라 401 대신 잘못된 요청으로 응답
        if (memberSort == MemberSort.TASTE && viewerId == null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "취향이 비슷한 순은 로그인한 회원만 볼 수 있습니다.");
        }
        String name = normalizeName(query);
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        int pageNumber = Math.max(page, 0);
        if (name != null && name.codePointCount(0, name.length()) > MAX_NAME_LENGTH) {
            return new MemberPageResponseDto(List.of(), pageNumber, pageSize, 0, 0);
        }

        LocalDateTime activeSince = LocalDateTime.now(clock).minusDays(properties.activeDays());
        Page<MemberRow> rows = memberBrowseRepository.browse(memberSort, name, activeSince, viewerId,
                PageRequest.of(pageNumber, pageSize));
        List<Long> ids = rows.getContent().stream().map(MemberRow::userId).toList();
        Map<Long, Long> recentCounts = new HashMap<>();
        for (MemberRow row : rows.getContent()) {
            if (row.recentReviewCount() != null) {
                recentCounts.put(row.userId(), row.recentReviewCount());
            }
        }
        return new MemberPageResponseDto(members(ids, recentCounts, viewerId), rows.getNumber(), rows.getSize(),
                rows.getTotalElements(), rows.getTotalPages());
    }

    // 비어 있으면 활발한 순
    private MemberSort parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return MemberSort.ACTIVE;
        }
        return MemberSort.findByCode(sort)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST,
                        "sort는 active, followers, new, taste 중 하나여야 합니다."));
    }

    private static String normalizeName(String query) {
        if (query == null || query.isBlank()) {
            return null;
        }
        return query.strip().toLowerCase(Locale.ROOT);
    }

    // ids 순서 유지. 조회 사이에 탈퇴해 사라진 회원은 건너뜀
    private List<MemberResponseDto> members(List<Long> ids, Map<Long, Long> recentCounts, Long viewerId) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, User> users = userRepository.findAllById(ids).stream()
                .filter(user -> !user.isWithdrawn())
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, Long> reviewCounts = countMap(reviewRepository.countLiveByUserIds(ids));
        Map<Long, Long> followerCounts = countMap(followRepository.countFollowersByUserIds(ids));
        Map<Long, List<String>> genres = genreLabels(ids);
        Set<Long> followed = viewerId == null ? Set.of()
                : new HashSet<>(followRepository.findFollowedUserIds(viewerId, ids));
        // 정렬과 관계없이 내 이웃인 회원의 행에 퍼센트. 목록 쿼리에 조인하지 않고 기본 키로 따로 읽음
        Map<Long, Integer> matchPercents = viewerId == null ? Map.of()
                : tasteMatchRepository.findMatchPercents(viewerId, ids);

        return ids.stream()
                .filter(users::containsKey)
                .map(users::get)
                .map(user -> new MemberResponseDto(
                        user.getId(),
                        user.getUsername(),
                        user.getAvatarPath(),
                        OgText.truncate(user.getBio(), BIO_LENGTH),
                        reviewCounts.getOrDefault(user.getId(), 0L),
                        followerCounts.getOrDefault(user.getId(), 0L),
                        genres.getOrDefault(user.getId(), List.of()),
                        !user.getId().equals(viewerId) && followed.contains(user.getId()),
                        recentCounts.get(user.getId()),
                        matchPercents.get(user.getId())))
                .toList();
    }

    private static Map<Long, Long> countMap(List<UserCount> counts) {
        return counts.stream().collect(Collectors.toMap(UserCount::userId, UserCount::count));
    }

    // 장르 선언 순서로 앞의 몇 개만
    private Map<Long, List<String>> genreLabels(Collection<Long> userIds) {
        Map<Long, Set<PreferredGenre>> byUser = new HashMap<>();
        for (UserGenre row : userRepository.findPreferredGenresByUserIds(userIds)) {
            byUser.computeIfAbsent(row.getUserId(), id -> EnumSet.noneOf(PreferredGenre.class)).add(row.getGenre());
        }
        Map<Long, List<String>> labels = new HashMap<>();
        byUser.forEach((userId, genres) -> labels.put(userId, genres.stream()
                .limit(GENRE_COUNT)
                .map(PreferredGenre::getLabel)
                .toList()));
        return labels;
    }
}
