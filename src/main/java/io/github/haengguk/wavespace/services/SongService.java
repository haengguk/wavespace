package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistStatsResponseDto;
import io.github.haengguk.wavespace.dto.GenreCountResponseDto;
import io.github.haengguk.wavespace.dto.RatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.dto.SongStatusResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SongLike;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.ListenStats;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class SongService {
    private static final int MAX_GENRES = 50;
    private static final int TOP_TRACK_LIMIT = 10;
    // 긴 문장을 붙여 넣어도 조건이 끝없이 늘지 않게 하는 상한
    private static final int MAX_SEARCH_WORDS = 8;
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");
    // 목록과 검색에는 스토어에 있는 곡만 보여 준다.
    private static final CatalogStatus ACTIVE = CatalogStatus.ACTIVE;

    private final SongRepository songRepository;
    private final SongLikeRepository songLikeRepository;
    private final ListenLaterRepository listenLaterRepository;
    private final ListenRepository listenRepository;
    private final ReviewRepository reviewRepository;
    private final MusicSearchService musicSearchService;
    private final UserRepository userRepository;
    private final SongVersionService songVersionService;

    public SongService(
            SongRepository songRepository,
            SongLikeRepository songLikeRepository,
            ListenLaterRepository listenLaterRepository,
            ListenRepository listenRepository,
            ReviewRepository reviewRepository,
            MusicSearchService musicSearchService,
            UserRepository userRepository,
            SongVersionService songVersionService) {
        this.songRepository = songRepository;
        this.songLikeRepository = songLikeRepository;
        this.listenLaterRepository = listenLaterRepository;
        this.listenRepository = listenRepository;
        this.reviewRepository = reviewRepository;
        this.musicSearchService = musicSearchService;
        this.userRepository = userRepository;
        this.songVersionService = songVersionService;
    }

    // 외부 조회와 곡 저장을 각각 짧은 트랜잭션으로 처리하려고 호출자의 트랜잭션 밖에서만 실행한다.
    @Transactional(propagation = Propagation.NEVER)
    public Song findOrCreate(Long itunesTrackId) {
        Optional<Song> existing = songRepository.findByItunesTrackId(itunesTrackId);
        if (existing.isPresent()) {
            return existing.get();
        }

        // 곡 정보는 클라이언트가 보낸 값을 믿지 않고 iTunes에서 직접 가져온다.
        Song newSong = musicSearchService.lookupTrack(itunesTrackId)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "존재하지 않는 곡입니다."))
                .toSong();
        try {
            return songVersionService.saveNew(newSong);
        } catch (DataIntegrityViolationException e) {
            // 동시에 같은 곡을 만든 요청이 먼저 저장했으면 그 곡을 사용한다.
            return songRepository.findByItunesTrackId(itunesTrackId).orElseThrow(() -> e);
        }
    }

    public Song getSongById(Long id) {
        return songRepository.findById(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 노래가 없습니다"));
    }

    public SongResponseDto getSongResponseById(Long id) {
        Song song = getSongById(id);
        musicSearchService.prefetchArtistMedia(song.getItunesArtistId());
        return SongResponseDto.from(song);
    }

    // 저장 전 곡은 iTunes 조회 결과를 저장 없이 id 없는 응답으로 반환, 외부 호출 중 DB 커넥션을 잡지 않도록 트랜잭션 밖에서 실행
    @Transactional(propagation = Propagation.NEVER)
    public Optional<SongResponseDto> getSongResponseByItunesId(Long itunesTrackId) {
        Optional<SongResponseDto> response = songRepository.findByItunesTrackId(itunesTrackId)
                .map(SongResponseDto::from)
                .or(() -> musicSearchService.lookupTrack(itunesTrackId).map(result -> {
                    Song unsaved = result.toSong();
                    SongResponseDto fromItunes = SongResponseDto.from(unsaved);
                    fromItunes.setRatingSongId(songVersionService.findSavedVersion(unsaved).orElse(null));
                    fromItunes.setStoreUrl(result.getTrackViewUrl());
                    return fromItunes;
                }));
        response.ifPresent(found -> musicSearchService.prefetchArtistMedia(found.getItunesArtistId()));
        return response;
    }

    public Page<SongResponseDto> getSongs(Pageable pageable, boolean onlyReviewed) {
        if (onlyReviewed) {
            return songRepository.findShownReviewed(pageable).map(SongResponseDto::from);
        }
        return songRepository.findByCatalogStatus(ACTIVE, pageable).map(SongResponseDto::from);
    }

    // 제목만으로 찾은 곡이 없으면 'LUSH monday off'처럼 제목과 아티스트를 함께 적은 검색어로 보고 낱말마다 찾음.
    // 'k-pop'처럼 띄어 쓰지 않은 검색어는 짧게 쪼개져 엉뚱한 곡이 걸리므로 제외
    public Page<SongResponseDto> searchByTitle(String title, Pageable pageable) {
        Page<Song> songs = songRepository.findByTitleContainingIgnoreCaseAndCatalogStatus(title, ACTIVE, pageable);
        List<String> words = searchWords(title);
        if (songs.getTotalElements() == 0 && words.size() > 1 && title.strip().contains(" ")) {
            songs = songRepository.findAll(titleOrArtistHasAll(words), pageable);
        }
        return songs.map(SongResponseDto::from);
    }

    // 기호로도 나누므로 LIKE의 와일드카드(%, _)는 남지 않음
    private static List<String> searchWords(String query) {
        return NON_WORD.splitAsStream(query.toLowerCase(Locale.ROOT))
                .filter(word -> !word.isEmpty())
                .distinct()
                .limit(MAX_SEARCH_WORDS)
                .toList();
    }

    private static Specification<Song> titleOrArtistHasAll(List<String> words) {
        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(builder.equal(root.get("catalogStatus"), ACTIVE));
            for (String word : words) {
                String pattern = "%" + word + "%";
                predicates.add(builder.or(
                        builder.like(builder.lower(root.<String>get("title")), pattern),
                        builder.like(builder.lower(root.<String>get("artist")), pattern)));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }

    public Page<SongResponseDto> searchByArtist(String artist, Pageable pageable) {
        return songRepository.findByArtistContainingIgnoreCaseAndCatalogStatus(artist, ACTIVE, pageable).map(SongResponseDto::from);
    }

    // 첫 페이지가 모자라면 장르 무관 인기 곡으로 채운다. 둘째 페이지부터는 채우지 않아 페이지 경계를 단순하게 유지한다.
    // reviewerId가 있으면 그 사용자가 이미 평가한 곡은 모든 단계에서 뺀다.
    public Page<SongResponseDto> getPopularSongs(List<String> genreCodes, Pageable pageable, Long reviewerId) {
        List<String> genreNames = toItunesGenreNames(genreCodes);
        if (genreNames.isEmpty()) {
            List<Song> songs = reviewerId == null
                    ? songRepository.findPopular(pageable)
                    : songRepository.findPopularNotReviewedBy(reviewerId, pageable);
            long total = reviewerId == null
                    ? songRepository.countShown()
                    : songRepository.countNotReviewedBy(reviewerId);
            return new PageImpl<>(songs.stream().map(SongResponseDto::from).toList(), pageable, total);
        }

        Page<Song> byGenre = reviewerId == null
                ? songRepository.findPopularByGenres(genreNames, pageable)
                : songRepository.findPopularByGenresNotReviewedBy(genreNames, reviewerId, pageable);
        List<Song> songs = new ArrayList<>(byGenre.getContent());
        if (pageable.getPageNumber() > 0 || songs.size() >= pageable.getPageSize()) {
            return byGenre.map(SongResponseDto::from);
        }

        List<Long> excludedIds = songs.isEmpty() ? List.of(-1L) : songs.stream().map(Song::getId).toList();
        Pageable fillPage = PageRequest.of(0, pageable.getPageSize() - songs.size());
        songs.addAll(reviewerId == null
                ? songRepository.findPopularExcluding(excludedIds, fillPage)
                : songRepository.findPopularExcludingNotReviewedBy(excludedIds, reviewerId, fillPage));
        return new PageImpl<>(songs.stream().map(SongResponseDto::from).toList(), pageable, songs.size());
    }

    private List<String> toItunesGenreNames(List<String> genreCodes) {
        if (genreCodes == null) {
            return List.of();
        }
        List<String> names = new ArrayList<>();
        for (String code : genreCodes) {
            names.addAll(CatalogFilters.itunesGenreNames(CatalogFilters.genre(code)));
        }
        return names;
    }

    public List<GenreCountResponseDto> getGenreCounts() {
        return songRepository.findGenreCounts(PageRequest.of(0, MAX_GENRES));
    }

    public Page<SongResponseDto> searchByGenre(String genre, Pageable pageable) {
        return songRepository.findByGenreIgnoreCaseAndCatalogStatus(genre, ACTIVE, pageable).map(SongResponseDto::from);
    }

    // 선호 장르 하나로 묶은 iTunes 장르들의 곡을 평가 많은 순으로. 순서가 정해져 있어 요청의 sort는 쓰지 않음
    public Page<SongResponseDto> searchByPreferredGenre(String genreCode, Pageable pageable) {
        List<String> genreNames = CatalogFilters.itunesGenreNames(CatalogFilters.genre(genreCode));
        Pageable page = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
        return songRepository.findPopularByGenres(genreNames, page).map(SongResponseDto::from);
    }

    // 같은 곡의 다른 판이 여러 번 나오지 않도록, 후보를 넉넉히 읽어 묶은 뒤 상위 곡만 돌려준다.
    public List<SongResponseDto> getTopTracksByArtist(String artistName) {
        List<Song> candidates = songRepository
                .findTop50ByArtistContainingIgnoreCaseAndCatalogStatusOrderByAverageRatingDescReviewCountDescIdAsc(
                        artistName, ACTIVE);
        return SongDuplicates.representatives(candidates).stream()
                .limit(TOP_TRACK_LIMIT)
                .map(SongResponseDto::from)
                .toList();
    }

    public ArtistStatsResponseDto getArtistStats(String artistName) {
        List<Song> songs = songRepository
                .findByArtistContainingIgnoreCaseAndReviewCountGreaterThanAndCatalogStatus(artistName, 0, ACTIVE);
        // 평가 수와 평균이 모든 판에 똑같이 저장돼 있어 같은 곡은 한 번만 합산
        Collection<Song> counted = songs.stream()
                .collect(Collectors.toMap(Song::versionKey, Function.identity(), (first, other) -> first))
                .values();
        long reviewCount = counted.stream().mapToLong(Song::getReviewCount).sum();
        double ratingSum = counted.stream().mapToDouble(song -> song.getAverageRating() * song.getReviewCount()).sum();
        double average = reviewCount == 0 ? 0.0 : Math.round(ratingSum / reviewCount * 10.0) / 10.0;
        return new ArtistStatsResponseDto(reviewCount, average, SongDuplicates.representatives(songs).size());
    }

    @Transactional
    public void toggleSongLike(Long songId, Long userId) {
        User user = userRepository.getReferenceById(userId);
        Song song = songRepository.findByIdForUpdate(songId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 노래가 없습니다"));

        Optional<SongLike> existingLike = songLikeRepository
                .findBySongAndUser(song, user);

        if (existingLike.isPresent()) {
            songLikeRepository.delete(existingLike.get());
            song.decreaseLikeCount();
        } else {
            songLikeRepository.save(new SongLike(user, song));
            song.increaseLikeCount();
        }
    }

    // 내 평가만 같은 곡의 다른 판까지 확인. 좋아요·나중에 듣기·들은 날은 판마다 따로
    public SongStatusResponseDto getSongStatus(Long songId, Long userId) {
        getSongById(songId);
        boolean liked = songLikeRepository.existsBySongIdAndUserId(songId, userId);
        boolean listenLater = listenLaterRepository.existsBySongIdAndUserId(songId, userId);
        ListenStats listens = listenRepository.findStatsBySong(userId, songId);
        ReviewResponseDto myReview = reviewRepository
                .findBySongIdInAndUserIdAndDeletedAtIsNull(songVersionService.versionIds(songId), userId)
                // 곡 리뷰라 아티스트 사진 없음
                .map(review -> ReviewResponseDto.from(review, null))
                .orElse(null);
        return new SongStatusResponseDto(liked, listenLater, myReview != null, myReview,
                listens.countOrZero(), listens.lastListenedOn());
    }

    public RatingSummaryResponseDto getRatingSummary(Long songId) {
        getSongById(songId);
        List<Long> versionIds = songVersionService.versionIds(songId);
        RatingDistribution distribution = RatingDistribution.from(reviewRepository.countRatingsBySongIds(versionIds));
        return new RatingSummaryResponseDto(songId, distribution.total(),
                reviewRepository.countWrittenBySongIds(versionIds), distribution.average(), distribution.buckets());
    }

    // 평가를 함께 세는 같은 곡의 번호
    public List<Long> versionIds(Long songId) {
        return songVersionService.versionIds(songId);
    }

    // 리뷰 통계를 바꾸는 쓰기는 같은 곡의 모든 판을 먼저 잠근 뒤 시작. 서로 다른 판에 동시에 들어온 평가가 집계에서 빠지는 것과,
    // 리뷰 INSERT가 곡 행에 거는 FK 락과 엇갈려 교착하는 것 방지
    @Transactional
    public Song lockSong(Long songId) {
        songVersionService.lockVersions(List.of(songId));
        return getSongById(songId);
    }

    @Transactional
    public void updateSongStats(Long songId) {
        List<Long> versionIds = songVersionService.lockVersions(List.of(songId));
        ReviewStats stats = reviewRepository.findStatsBySongIds(versionIds);
        songRepository.findAllById(versionIds)
                .forEach(song -> song.applyReviewStats(stats.reviewCount(), stats.averageRating()));
    }
}
