package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.ArtistStatsResponseDto;
import io.github.haengguk.wavespace.dto.OgPreviewResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubject;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;

import static io.github.haengguk.wavespace.services.OgText.SEPARATOR;
import static io.github.haengguk.wavespace.services.OgText.join;

// DB에 저장된 대상만 다루고 외부 조회는 하지 않음(세트리스트는 OgSetlistPreviewLoader). 삭제·숨김·빈 리스트·탈퇴 사용자·내려간 곡은 404
@Service
@Transactional(readOnly = true)
public class OgPreviewLoader {

    static final int REVIEW_EXCERPT_LENGTH = 100;
    static final int LIST_DESCRIPTION_LENGTH = 80;
    static final int POST_EXCERPT_LENGTH = 100;
    // KOPIS 이용 조건의 출처 표기를 미리보기 문구에 맞게 줄인 것
    static final String KOPIS_CREDIT = "공연 정보 KOPIS";
    private static final String NOT_FOUND_MESSAGE = "미리보기 대상을 찾을 수 없습니다.";

    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final ReviewRepository reviewRepository;
    private final MusicListRepository musicListRepository;
    private final UserRepository userRepository;
    private final ArtistRepository artistRepository;
    private final PostRepository postRepository;
    private final ConcertRepository concertRepository;
    private final SongService songService;
    private final MusicListSummaryAssembler summaryAssembler;

    public OgPreviewLoader(SongRepository songRepository, AlbumRepository albumRepository,
            ReviewRepository reviewRepository, MusicListRepository musicListRepository,
            UserRepository userRepository, ArtistRepository artistRepository, PostRepository postRepository,
            ConcertRepository concertRepository, SongService songService,
            MusicListSummaryAssembler summaryAssembler) {
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.reviewRepository = reviewRepository;
        this.musicListRepository = musicListRepository;
        this.userRepository = userRepository;
        this.artistRepository = artistRepository;
        this.postRepository = postRepository;
        this.concertRepository = concertRepository;
        this.songService = songService;
        this.summaryAssembler = summaryAssembler;
    }

    // 예외(404)는 캐시에 남지 않으므로 대상이 생기거나 복구되면 바로 반영
    @Cacheable(cacheNames = CacheConfig.OG_PREVIEW, key = "#kind + ':' + #id")
    public OgPreviewResponseDto load(String kind, String id) {
        return switch (kind) {
            case "songs" -> song(parseId(id));
            case "albums" -> album(parseId(id));
            case "reviews" -> review(parseId(id));
            case "lists" -> list(parseId(id));
            case "users" -> user(parseId(id));
            case "artists" -> artist(id.trim());
            case "board" -> post(parseId(id));
            case "concerts" -> concert(id);
            default -> throw notFound();
        };
    }

    private OgPreviewResponseDto song(long itunesTrackId) {
        Song song = songRepository.findByItunesTrackId(itunesTrackId)
                .filter(found -> found.getCatalogStatus() != CatalogStatus.REMOVED)
                .orElseThrow(OgPreviewLoader::notFound);
        String description = join("곡", year(song.getReleaseYear()),
                OgText.ratingSummary(song.getReviewCount(), song.getAverageRating()));
        return new OgPreviewResponseDto(titleWithArtist(song.getTitle(), song.getArtist()), description,
                OgText.cover600(song.visibleImageUrl()), "/songs/" + itunesTrackId);
    }

    private OgPreviewResponseDto album(long itunesCollectionId) {
        Album album = albumRepository.findByItunesCollectionId(itunesCollectionId)
                .filter(found -> found.getCatalogStatus() != CatalogStatus.REMOVED)
                .orElseThrow(OgPreviewLoader::notFound);
        String description = join("앨범", year(album.getReleaseYear()),
                OgText.ratingSummary(album.getReviewCount(), album.getAverageRating()));
        return new OgPreviewResponseDto(titleWithArtist(album.getTitle(), album.getArtist()), description,
                OgText.cover600(album.visibleImageUrl()), "/albums/" + itunesCollectionId);
    }

    private OgPreviewResponseDto review(long reviewId) {
        Review review = reviewRepository.findDetailByIdAndDeletedAtIsNull(reviewId)
                .orElseThrow(OgPreviewLoader::notFound);
        ReviewSubject subject = ReviewSubject.of(review);
        if (subject.removed()) {
            throw notFound();
        }
        String targetTitle = subject.title();
        String cover = subject.imageUrl();
        String author = review.getUser() == null ? User.WITHDRAWN_DISPLAY_NAME : review.getUser().getDisplayName();

        String stars = "★ " + review.getRating().toPlainString();
        String excerpt = OgText.truncate(review.getComment(), REVIEW_EXCERPT_LENGTH);
        String description = excerpt.isEmpty() ? stars : stars + SEPARATOR + excerpt;
        return new OgPreviewResponseDto(author + "님의 " + OgText.clean(targetTitle) + " 리뷰", description,
                OgText.cover600(cover), "/reviews/" + reviewId);
    }

    private OgPreviewResponseDto list(long listId) {
        // 빈 리스트와 비공개 리스트는 작성자에게만 보이므로 공개 미리보기에서는 없는 것과 같게 처리
        MusicList list = musicListRepository.findDetailById(listId)
                .filter(found -> found.isVisibleTo(null))
                .orElseThrow(OgPreviewLoader::notFound);
        String description = join(list.getUser().getDisplayName() + "님의 리스트", list.getItemCount() + "개",
                OgText.truncate(list.getDescription(), LIST_DESCRIPTION_LENGTH));
        String cover = summaryAssembler.previewImages(List.of(listId)).getOrDefault(listId, List.of()).stream()
                .findFirst().orElse(null);
        return new OgPreviewResponseDto(OgText.clean(list.getTitle()), description, OgText.cover600(cover),
                "/lists/" + listId);
    }

    private OgPreviewResponseDto user(long userId) {
        User user = userRepository.findById(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(OgPreviewLoader::notFound);
        long reviews = reviewRepository.countByUserIdAndDeletedAtIsNull(userId);
        long lists = musicListRepository.countPublicByOwner(userId);
        return new OgPreviewResponseDto(user.getUsername(), "리뷰 " + reviews + SEPARATOR + "리스트 " + lists,
                null, "/users/" + userId);
    }

    private OgPreviewResponseDto artist(String name) {
        // 아티스트 ID를 아직 채우지 못한 기존 곡도 아티스트 페이지가 있으므로 이름 일치로 존재 확인
        if (!songRepository.existsByArtistIgnoreCaseAndCatalogStatus(name, CatalogStatus.ACTIVE)) {
            throw notFound();
        }
        Optional<Artist> artist = songRepository.findArtistIdsByExactName(name, PageRequest.of(0, 1)).stream()
                .findFirst()
                .flatMap(artistRepository::findByItunesArtistId);
        String displayName = artist.map(Artist::getName).orElse(name);
        String summary = artistRatingSummary(artist.orElse(null), name);
        Artist photo = artist.filter(OgText::hasPhoto).orElse(null);
        String description = photo == null ? summary : join(summary, OgText.photoCredit(photo));
        return new OgPreviewResponseDto(displayName, description, photo == null ? null : OgText.photoUrl(photo),
                "/artists/" + UriUtils.encodePathSegment(name, StandardCharsets.UTF_8));
    }

    // 아티스트 직접 평가가 있으면 그 평가, 없으면 곡 평가 요약
    private String artistRatingSummary(Artist artist, String name) {
        ReviewStats artistRatings = artist == null ? null : reviewRepository.findStatsByArtistId(artist.getId());
        if (artistRatings != null && artistRatings.reviewCount() > 0) {
            return "평가 " + artistRatings.reviewCount() + SEPARATOR + "평균 "
                    + OgText.stars(artistRatings.averageRating());
        }
        ArtistStatsResponseDto stats = songService.getArtistStats(name);
        return stats.reviewCount() == 0 ? "아직 평가가 없어요"
                : "평가 " + stats.reviewCount() + SEPARATOR + "평균 " + OgText.stars(stats.averageRating());
    }

    private OgPreviewResponseDto post(long postId) {
        Post post = postRepository.findByIdAndDeletedAtIsNull(postId).orElseThrow(OgPreviewLoader::notFound);
        String description = join(post.getUser().getDisplayName() + "님의 글", "댓글 " + post.getCommentCount(),
                OgText.truncate(post.getContent(), POST_EXCERPT_LENGTH));
        // 요청으로 내린 곡이 첨부돼 있어도 글은 보이므로 커버만 뺌
        Song song = post.getSong();
        String cover = song == null || song.getCatalogStatus() == CatalogStatus.REMOVED ? null
                : song.visibleImageUrl();
        return new OgPreviewResponseDto(OgText.clean(post.getTitle()), description, OgText.cover600(cover),
                "/board/" + postId);
    }

    // 권리자 요청으로 내렸거나 KOPIS에서 사라진 공연은 상세 화면과 같이 404
    private OgPreviewResponseDto concert(String kopisId) {
        if (!ConcertQueryService.KOPIS_ID.matcher(kopisId).matches()) {
            throw notFound();
        }
        Concert concert = concertRepository.findByKopisId(kopisId)
                .filter(found -> found.getCatalogStatus() == CatalogStatus.ACTIVE)
                .orElseThrow(OgPreviewLoader::notFound);
        String description = join(OgText.dateRange(concert.getStartDate(), concert.getEndDate()),
                facilityName(concert.getVenueName()), KOPIS_CREDIT);
        return new OgPreviewResponseDto(OgText.clean(concert.getTitle()), description, concert.getPosterUrl(),
                "/concerts/" + kopisId);
    }

    // 상세를 받은 공연장은 "시설 (관)" 형태라 관 이름은 뺌
    private static String facilityName(String venueName) {
        String cleaned = OgText.clean(venueName);
        int hall = cleaned.indexOf(" (");
        return hall > 0 ? cleaned.substring(0, hall) : cleaned;
    }

    private static String titleWithArtist(String title, String artist) {
        String cleanedArtist = OgText.clean(artist);
        return cleanedArtist.isEmpty() ? OgText.clean(title) : OgText.clean(title) + SEPARATOR + cleanedArtist;
    }

    // 발매 연도를 모르면 0 또는 null
    private static String year(Integer releaseYear) {
        return releaseYear == null || releaseYear <= 0 ? "" : String.valueOf(releaseYear);
    }

    private static long parseId(String id) {
        try {
            long parsed = Long.parseLong(id);
            if (parsed > 0) {
                return parsed;
            }
        } catch (NumberFormatException ignored) {
            // 숫자가 아닌 번호는 아래에서 404
        }
        throw notFound();
    }

    private static BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE);
    }
}
