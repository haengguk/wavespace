package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RaterResponseDto;
import io.github.haengguk.wavespace.dto.RatingOnlyRatersResponseDto;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.RaterCount;
import io.github.haengguk.wavespace.repositories.ReviewRaterRepository;
import io.github.haengguk.wavespace.repositories.ReviewRaterRepository.RaterTarget;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

// 누가 평가했는지. 리뷰 내용은 ReviewService
@Service
@Transactional(readOnly = true)
public class RaterService {

    public static final int DEFAULT_PAGE_SIZE = 10;
    private static final int MAX_PAGE_SIZE = 50;
    // 화면이 인기 리뷰에 이미 보이는 사람을 빼고 한 명을 고르므로 여유를 둠
    private static final int FOLLOWED_LIMIT = 10;

    private final ReviewRaterRepository raterRepository;
    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;
    private final SongVersionService songVersionService;

    public RaterService(ReviewRaterRepository raterRepository, AlbumRepository albumRepository,
            ArtistRepository artistRepository, SongVersionService songVersionService) {
        this.raterRepository = raterRepository;
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
        this.songVersionService = songVersionService;
    }

    // rating이 없으면 모든 별점. targetId는 화면이 쓰는 번호. 곡은 곡 번호, 앨범과 아티스트는 iTunes 번호
    public RatingOnlyRatersResponseDto getRatingOnly(ReviewSubjectType type, Long targetId, BigDecimal rating,
            int page, int size, Long viewerId) {
        Byte ratingHalf = ReviewService.ratingHalfFilter(rating);
        int pageNumber = Math.max(page, 0);
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        return findTarget(type, targetId)
                .map(target -> ratingOnlyPage(target, ratingHalf, pageNumber, pageSize, viewerId))
                .orElseGet(() -> new RatingOnlyRatersResponseDto(null, 0, 0, List.of(), pageNumber, pageSize, true));
    }

    // 최근에 평가한 순서. 비로그인이면 팔로우한 사람이 없으므로 조회하지 않음
    public List<RaterResponseDto> getFollowed(ReviewSubjectType type, Long targetId, Long viewerId) {
        if (viewerId == null) {
            return List.of();
        }
        return findTarget(type, targetId)
                .map(target -> toDtos(raterRepository.findFollowedBy(viewerId, target, FOLLOWED_LIMIT)))
                .orElseGet(List::of);
    }

    private RatingOnlyRatersResponseDto ratingOnlyPage(RaterTarget target, Byte ratingHalf, int page, int size,
            Long viewerId) {
        RaterCount count = raterRepository.countRatingOnly(target, ratingHalf);
        int offset = (int) Math.min((long) page * size, Integer.MAX_VALUE);
        // 한 건 더 읽어 다음 페이지 여부 판단
        List<Review> found = count.live() == 0
                ? List.of()
                : raterRepository.findRatingOnly(target, ratingHalf, offset, size + 1);
        List<RaterResponseDto> content = toDtos(found.subList(0, Math.min(found.size(), size)));
        RaterResponseDto lead = page > 0 || content.isEmpty()
                ? null
                : findFollowedLead(target, ratingHalf, viewerId).orElseGet(() -> content.get(0));
        return new RatingOnlyRatersResponseDto(lead, count.total(), count.withdrawn(), content, page, size,
                found.size() <= size);
    }

    private Optional<RaterResponseDto> findFollowedLead(RaterTarget target, Byte ratingHalf, Long viewerId) {
        if (viewerId == null) {
            return Optional.empty();
        }
        return raterRepository.findRatingOnlyFollowedBy(viewerId, target, ratingHalf, 1).stream()
                .map(RaterResponseDto::from)
                .findFirst();
    }

    // 앨범·아티스트 행이 아직 없으면 평가도 없음
    private Optional<RaterTarget> findTarget(ReviewSubjectType type, Long targetId) {
        Optional<List<Long>> rowIds = switch (type) {
            case SONG -> Optional.of(songVersionService.versionIds(targetId));
            case ALBUM -> albumRepository.findByItunesCollectionId(targetId).map(album -> List.of(album.getId()));
            case ARTIST -> artistRepository.findByItunesArtistId(targetId).map(artist -> List.of(artist.getId()));
        };
        return rowIds.map(ids -> new RaterTarget(type, ids));
    }

    private static List<RaterResponseDto> toDtos(List<Review> reviews) {
        return reviews.stream().map(RaterResponseDto::from).toList();
    }
}
