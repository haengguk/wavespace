package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.FollowSuggestionResponseDto;
import io.github.haengguk.wavespace.dto.FollowSuggestionResponseDto.RecentSong;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.repositories.UserRepository.UserGenre;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class FollowSuggestionService {

    static final int RECENT_SONG_COUNT = 3;
    static final int ACTIVE_REVIEW_DAYS = 30;
    // 빈 목록은 IN 절이 성립하지 않으므로 어떤 장르 코드와도 같지 않은 값으로 대체
    private static final String NO_GENRE = "";

    private final UserRepository userRepository;
    private final ReviewRepository reviewRepository;

    public FollowSuggestionService(UserRepository userRepository, ReviewRepository reviewRepository) {
        this.userRepository = userRepository;
        this.reviewRepository = reviewRepository;
    }

    public List<FollowSuggestionResponseDto> getSuggestions(Long viewerId, int size) {
        User viewer = userRepository.findById(viewerId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        Set<PreferredGenre> myGenres = viewer.getPreferredGenres();

        List<Long> candidateIds = userRepository.findSuggestedUserIds(viewerId, genreCodes(myGenres),
                LocalDateTime.now().minusDays(ACTIVE_REVIEW_DAYS), pageSizeOf(size));
        if (candidateIds.isEmpty()) {
            return List.of();
        }

        // 후보별 조회는 한 번씩만 실행. 후보 수와 무관하게 쿼리 수 고정
        Map<Long, User> users = userRepository.findAllById(candidateIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, Set<PreferredGenre>> genresByUser = genresOf(candidateIds);
        Map<Long, List<RecentSong>> songsByUser = recentSongsOf(candidateIds);

        return candidateIds.stream()
                .map(users::get)
                .map(user -> new FollowSuggestionResponseDto(
                        user.getId(),
                        user.getUsername(),
                        user.getAvatarPath(),
                        user.getBio() != null ? user.getBio() : "",
                        overlappingLabels(genresByUser.getOrDefault(user.getId(), Set.of()), myGenres),
                        songsByUser.getOrDefault(user.getId(), List.of())))
                .toList();
    }

    private Map<Long, Set<PreferredGenre>> genresOf(Collection<Long> userIds) {
        Map<Long, Set<PreferredGenre>> result = new HashMap<>();
        for (UserGenre row : userRepository.findPreferredGenresByUserIds(userIds)) {
            result.computeIfAbsent(row.getUserId(), id -> EnumSet.noneOf(PreferredGenre.class)).add(row.getGenre());
        }
        return result;
    }

    private Map<Long, List<RecentSong>> recentSongsOf(Collection<Long> userIds) {
        List<Long> reviewIds = reviewRepository.findRecentCoverReviewIds(userIds, RECENT_SONG_COUNT);
        if (reviewIds.isEmpty()) {
            return Map.of();
        }
        return reviewRepository.findByIdInAndDeletedAtIsNull(reviewIds).stream()
                .sorted(Comparator.comparing(Review::getCreatedAt).reversed()
                        .thenComparing(Comparator.comparing(Review::getId).reversed()))
                .collect(Collectors.groupingBy(review -> review.getUser().getId(),
                        Collectors.mapping(review -> new RecentSong(review.getSong().getId(),
                                review.getSong().getTitle(), review.getSong().visibleImageUrl()),
                                Collectors.toList())));
    }

    private List<String> overlappingLabels(Set<PreferredGenre> theirs, Set<PreferredGenre> mine) {
        return mine.stream()
                .filter(theirs::contains)
                .sorted()
                .map(PreferredGenre::getLabel)
                .toList();
    }

    private List<String> genreCodes(Set<PreferredGenre> genres) {
        if (genres.isEmpty()) {
            return List.of(NO_GENRE);
        }
        return genres.stream().map(PreferredGenre::name).toList();
    }

    private int pageSizeOf(int size) {
        if (size < 1) {
            return FollowService.DEFAULT_PAGE_SIZE;
        }
        return Math.min(size, FollowService.MAX_PAGE_SIZE);
    }
}
