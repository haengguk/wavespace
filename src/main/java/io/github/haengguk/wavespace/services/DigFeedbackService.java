package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigFeedbackRequestDto;
import io.github.haengguk.wavespace.dto.DigFeedbackResponseDto;
import io.github.haengguk.wavespace.dto.DigSavedSongDto;
import io.github.haengguk.wavespace.dto.DigSongDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.DigFeedback;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigFeedbackRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 디깅 카드 판단 저장, 직전 판단 되돌리기, 디깅에서 담은 곡 목록. 담기는 나중에 듣기와 따로 두고 판단 기록으로만 관리
@Service
public class DigFeedbackService {

    private static final String RATE_WITHOUT_RATING_MESSAGE = "별점을 남긴 곡만 평가로 기록할 수 있습니다.";
    private static final String RATE_UNDO_MESSAGE = "평가한 곡은 되돌릴 수 없습니다. 곡 화면에서 내 평가를 삭제해 주세요.";
    private static final int MAX_PAGE_SIZE = 50;

    // 서버가 확인한 출처. 확인하지 못하면 모두 비움
    private record Origin(DigSource source, Long seedArtistId, DigSeedKind seedKind, Long viaUserId, Long viaListId) {

        static final Origin NONE = new Origin(null, null, null, null, null);

        static Origin sourceOnly(DigSource source) {
            return new Origin(source, null, null, null, null);
        }

        static Origin ofSeed(DigSource source, Long seedArtistId) {
            return new Origin(source, seedArtistId, null, null, null);
        }

        // 시드를 확인하지 못했으면 종류도 남기지 않음
        Origin withSeedKind(DigSeedKind kind) {
            return seedArtistId == null ? this : new Origin(source, seedArtistId, kind, viaUserId, viaListId);
        }
    }

    private final DigFeedbackRepository feedbackRepository;
    private final SongRepository songRepository;
    private final ArtistRepository artistRepository;
    private final ReviewRepository reviewRepository;
    private final FollowRepository followRepository;
    private final ListenLaterRepository listenLaterRepository;
    private final DigCandidateRepository candidateRepository;
    private final TasteMatchRepository tasteMatchRepository;
    private final DigSessionProperties sessionProperties;
    private final TasteProperties tasteProperties;
    private final Clock clock;
    private final TransactionTemplate transactionTemplate;
    private final ArtistDigTrackOnDemandService digTrackOnDemand;
    private final DigPreferenceProperties preferences;
    private final SongVersionService songVersionService;

    public DigFeedbackService(DigFeedbackRepository feedbackRepository, SongRepository songRepository,
            ArtistRepository artistRepository, ReviewRepository reviewRepository, FollowRepository followRepository,
            ListenLaterRepository listenLaterRepository, DigCandidateRepository candidateRepository,
            TasteMatchRepository tasteMatchRepository, DigSessionProperties sessionProperties,
            TasteProperties tasteProperties, Clock clock, TransactionTemplate transactionTemplate,
            ArtistDigTrackOnDemandService digTrackOnDemand, DigPreferenceProperties preferences,
            SongVersionService songVersionService) {
        this.feedbackRepository = feedbackRepository;
        this.songRepository = songRepository;
        this.artistRepository = artistRepository;
        this.reviewRepository = reviewRepository;
        this.followRepository = followRepository;
        this.listenLaterRepository = listenLaterRepository;
        this.candidateRepository = candidateRepository;
        this.tasteMatchRepository = tasteMatchRepository;
        this.sessionProperties = sessionProperties;
        this.tasteProperties = tasteProperties;
        this.clock = clock;
        this.transactionTemplate = transactionTemplate;
        this.digTrackOnDemand = digTrackOnDemand;
        this.preferences = preferences;
        this.songVersionService = songVersionService;
    }

    // 담은 곡의 아티스트는 다음 판에 바로 쓰도록 주변 곡 수집을 요청. 저장이 되돌려졌는데 수집만 도는 일이 없게
    // 저장만 트랜잭션으로 묶고 커밋한 뒤 요청
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public DigFeedbackResponseDto save(Long userId, Long itunesTrackId, DigFeedbackRequestDto request) {
        Song song = transactionTemplate.execute(status -> saveFeedback(userId, itunesTrackId, request));
        if (request.action() == DigAction.SAVE && preferences.collectOnSave()) {
            digTrackOnDemand.requestInBackground(song.getItunesArtistId(), song.getArtist());
        }
        return new DigFeedbackResponseDto(itunesTrackId, request.action());
    }

    // 같은 곡을 다시 판단하면 판단·출처·판단 시각을 덮어씀. 넘긴 곡이 다시 후보가 되는 90일은 이 시각부터
    private Song saveFeedback(Long userId, Long itunesTrackId, DigFeedbackRequestDto request) {
        Song song = songRepository.findByItunesTrackId(itunesTrackId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 곡이 없습니다."));
        DigAction action = request.action();
        if (action == DigAction.RATE && !reviewRepository.existsBySongIdInAndUserIdAndDeletedAtIsNull(
                songVersionService.versionIds(song.getId()), userId)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, RATE_WITHOUT_RATING_MESSAGE);
        }
        Origin origin = verify(userId, song, request);
        feedbackRepository.upsert(userId, song.getId(), action.name(),
                origin.source() == null ? null : origin.source().name(), origin.seedArtistId(),
                origin.seedKind() == null ? null : origin.seedKind().name(), origin.viaUserId(), origin.viaListId(),
                LocalDateTime.now(clock));
        return song;
    }

    // 판단이 없으면 그대로 성공. 평가는 리뷰와 함께 남아야 해서 지우지 않음
    @Transactional
    public void undo(Long userId, Long itunesTrackId) {
        Optional<Song> song = songRepository.findByItunesTrackId(itunesTrackId);
        if (song.isEmpty()) {
            return;
        }
        Long songId = song.get().getId();
        if (feedbackRepository.deleteUnless(userId, songId, DigAction.RATE) == 0
                && feedbackRepository.existsByUserIdAndSongIdAndAction(userId, songId, DigAction.RATE)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, RATE_UNDO_MESSAGE);
        }
    }

    // 마지막으로 담기를 고른 순. 다시 넘기기로 바꾼 곡은 빠짐
    @Transactional(readOnly = true)
    public Page<DigSavedSongDto> getSaved(Long userId, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Page<DigFeedback> saved = feedbackRepository.findByUserIdAndAction(userId, DigAction.SAVE, pageable);
        List<Long> songIds = saved.map(DigFeedback::getSongId).getContent();
        if (songIds.isEmpty()) {
            return new PageImpl<>(List.of(), pageable, saved.getTotalElements());
        }
        Map<Long, Song> songs = songRepository.findAllById(songIds).stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));
        Set<Long> inListenLater = new HashSet<>(listenLaterRepository.findSongIdsByUserIdAndSongIdIn(userId, songIds));
        return saved.map(feedback -> new DigSavedSongDto(DigSongDto.from(songs.get(feedback.getSongId())),
                inListenLater.contains(feedback.getSongId()), feedback.getUpdatedAt()));
    }

    // 남의 이름으로 발견 알림을 만들지 못하도록 카드가 준 출처를 지금 DB로 다시 확인
    private Origin verify(Long userId, Song song, DigFeedbackRequestDto request) {
        DigSource source = request.source();
        if (source == null) {
            return Origin.NONE;
        }
        return switch (source) {
            case SIMILAR_ARTIST -> similarArtist(song, request.seedArtistId()).withSeedKind(request.seedKind());
            case SIMILAR_OF_SIMILAR -> secondHop(song, request.seedArtistId()).withSeedKind(request.seedKind());
            case KNOWN_ARTIST -> knownArtist(userId, song, request.seedArtistId()).withSeedKind(request.seedKind());
            case FRIEND_RATING -> friendRating(userId, song, request.viaUserId());
            case LIST_NEIGHBOR -> listNeighbor(song, request.viaListId());
            case LABEL_MATE -> labelMate(song, request.seedArtistId()).withSeedKind(request.seedKind());
            case FAN_RATING -> fanRating(userId, song, request.seedArtistId()).withSeedKind(request.seedKind());
            case TASTE_NEIGHBOR -> tasteNeighbor(userId, song, request.viaUserId());
            case GENRE_CATALOG -> genreCatalog(song, request.seedArtistId()).withSeedKind(request.seedKind());
            case SUBGENRE_ARTIST -> subgenreArtist(song, request.seedArtistId()).withSeedKind(request.seedKind());
            case GENRE_TOP, GENRE_CHART, CHART -> Origin.sourceOnly(source);
        };
    }

    // 직접 고르기의 보충 카드는 시드가 없어, 시드가 없거나 맞지 않아도 출처는 유지.
    // 카드를 고를 때처럼 시드 곡의 장르나 그 장르 묶음에 드는 다른 아티스트의 곡이어야 시드로 인정
    private Origin genreCatalog(Song song, Long seedItunesArtistId) {
        Origin withoutSeed = Origin.sourceOnly(DigSource.GENRE_CATALOG);
        if (seedItunesArtistId == null || song.getGenre() == null
                || seedItunesArtistId.equals(song.getItunesArtistId())) {
            return withoutSeed;
        }
        String genre = song.getGenre().toLowerCase(Locale.ROOT);
        boolean sameGenre = candidateRepository.findGenres(seedItunesArtistId).stream()
                .anyMatch(seedGenre -> DigCandidateFinder.genreNames(seedGenre.genre()).contains(genre));
        if (!sameGenre) {
            return withoutSeed;
        }
        return artistRepository.findByItunesArtistId(seedItunesArtistId)
                .map(seed -> Origin.ofSeed(DigSource.GENRE_CATALOG, seed.getId()))
                .orElse(withoutSeed);
    }

    private Origin labelMate(Song song, Long seedItunesArtistId) {
        if (seedItunesArtistId == null || song.getItunesArtistId() == null) {
            return Origin.NONE;
        }
        return feedbackRepository.findLabelMateSeedArtistId(seedItunesArtistId, song.getItunesArtistId(),
                        normalized(sessionProperties.indieDistributors()),
                        normalized(sessionProperties.domesticLabels()))
                .map(seedArtistId -> Origin.ofSeed(DigSource.LABEL_MATE, seedArtistId))
                .orElse(Origin.NONE);
    }

    // 레이블 표의 정규화 이름과 같은 규칙. 빈 목록의 IN ()은 문법 오류라 빈 문자열 하나로 갈음
    private static List<String> normalized(List<String> names) {
        List<String> values = names.stream().map(ArtistNames::normalize).filter(name -> !name.isEmpty()).toList();
        return values.isEmpty() ? List.of("") : values;
    }

    private Origin fanRating(Long userId, Song song, Long seedItunesArtistId) {
        if (seedItunesArtistId == null) {
            return Origin.NONE;
        }
        return feedbackRepository.findFanSeedArtistId(userId, seedItunesArtistId, song.getId(),
                        DigCandidateFinder.HIGH_RATING_HALF)
                .map(seedArtistId -> Origin.ofSeed(DigSource.FAN_RATING, seedArtistId))
                .orElse(Origin.NONE);
    }

    private Origin similarArtist(Song song, Long seedItunesArtistId) {
        if (seedItunesArtistId == null || song.getItunesArtistId() == null) {
            return Origin.NONE;
        }
        return feedbackRepository.findLinkedSeedArtistId(seedItunesArtistId, song.getItunesArtistId())
                .map(seedArtistId -> Origin.ofSeed(DigSource.SIMILAR_ARTIST, seedArtistId))
                .orElse(Origin.NONE);
    }

    private Origin secondHop(Song song, Long seedItunesArtistId) {
        if (seedItunesArtistId == null || song.getItunesArtistId() == null) {
            return Origin.NONE;
        }
        return feedbackRepository.findSecondHopSeedArtistId(seedItunesArtistId, song.getItunesArtistId())
                .map(seedArtistId -> Origin.ofSeed(DigSource.SIMILAR_OF_SIMILAR, seedArtistId))
                .orElse(Origin.NONE);
    }

    private Origin subgenreArtist(Song song, Long seedItunesArtistId) {
        if (seedItunesArtistId == null || song.getItunesArtistId() == null) {
            return Origin.NONE;
        }
        return feedbackRepository.findSubgenreSeedArtistId(seedItunesArtistId, song.getItunesArtistId())
                .map(seedArtistId -> Origin.ofSeed(DigSource.SUBGENRE_ARTIST, seedArtistId))
                .orElse(Origin.NONE);
    }

    // 시드는 곡의 아티스트 자신이고, 내가 그 아티스트를 리뷰·들은 기록·나중에 듣기·프로필 픽으로 알고 있어야 함
    private Origin knownArtist(Long userId, Song song, Long seedItunesArtistId) {
        if (seedItunesArtistId == null || !seedItunesArtistId.equals(song.getItunesArtistId())
                || !candidateRepository.findKnownItunesArtistIds(userId).contains(seedItunesArtistId)) {
            return Origin.NONE;
        }
        return artistRepository.findByItunesArtistId(seedItunesArtistId)
                .map(Artist::getId)
                .map(seedArtistId -> Origin.ofSeed(DigSource.KNOWN_ARTIST, seedArtistId))
                .orElse(Origin.NONE);
    }

    private Origin friendRating(Long userId, Song song, Long viaUserId) {
        if (viaUserId == null || !followRepository.existsByFollowerIdAndFolloweeId(userId, viaUserId)
                || !reviewRepository.existsBySongIdAndUserIdAndRatingHalfGreaterThanEqualAndDeletedAtIsNull(
                        song.getId(), viaUserId, (byte) DigCandidateFinder.HIGH_RATING_HALF)) {
            return Origin.NONE;
        }
        return new Origin(DigSource.FRIEND_RATING, null, null, viaUserId, null);
    }

    // 카드를 본 뒤 팔로우했어도 출처는 그대로 인정. 이웃 목록에 지금 기준 이상으로 있고 그 사람이 이 곡을 아주 높게 평가했어야 함
    private Origin tasteNeighbor(Long userId, Song song, Long viaUserId) {
        if (viaUserId == null || !tasteMatchRepository.isNeighbor(userId, viaUserId, tasteProperties.digMinPercent())
                || !reviewRepository.existsBySongIdAndUserIdAndRatingHalfGreaterThanEqualAndDeletedAtIsNull(
                        song.getId(), viaUserId, RatingScale.toHalf(tasteProperties.digMinRating()))) {
            return Origin.NONE;
        }
        return new Origin(DigSource.TASTE_NEIGHBOR, null, null, viaUserId, null);
    }

    private Origin listNeighbor(Song song, Long viaListId) {
        if (viaListId == null || !feedbackRepository.isSongInPublicList(viaListId, song.getId())) {
            return Origin.NONE;
        }
        return new Origin(DigSource.LIST_NEIGHBOR, null, null, null, viaListId);
    }
}
