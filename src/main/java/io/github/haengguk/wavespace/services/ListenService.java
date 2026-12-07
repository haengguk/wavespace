package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DiaryEntryResponseDto;
import io.github.haengguk.wavespace.dto.ListenCreateResponseDto;
import io.github.haengguk.wavespace.dto.ListenRequestDto;
import io.github.haengguk.wavespace.dto.ListenResponseDto;
import io.github.haengguk.wavespace.dto.ListenUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Listen;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.ListenStats;
import io.github.haengguk.wavespace.repositories.ListenedReview;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

// 들은 기록(다이어리). 리뷰는 대상당 1개이고 기록은 날짜별로 여러 번 남길 수 있음
@Service
@Transactional(readOnly = true)
public class ListenService {

    public static final LocalDate EARLIEST_LISTENED_ON = LocalDate.of(1900, 1, 1);
    private static final int MAX_PAGE_SIZE = 50;
    private static final String DUPLICATE_MESSAGE = "이미 이 날짜에 기록했습니다.";

    private final ListenRepository listenRepository;
    private final ListenLaterRepository listenLaterRepository;
    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final SongService songService;
    private final AlbumService albumService;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public ListenService(ListenRepository listenRepository, ListenLaterRepository listenLaterRepository,
            ReviewRepository reviewRepository, UserRepository userRepository, SongRepository songRepository,
            AlbumRepository albumRepository, SongService songService, AlbumService albumService,
            TransactionTemplate transactionTemplate, Clock clock) {
        this.listenRepository = listenRepository;
        this.listenLaterRepository = listenLaterRepository;
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.songService = songService;
        this.albumService = albumService;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    // 곡·앨범 조회와 생성(외부 호출 포함)은 트랜잭션 밖에서 끝내고, 기록 저장과 나중에 듣기 제거만 하나의 트랜잭션으로 묶음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ListenCreateResponseDto create(Long userId, ListenRequestDto request) {
        validateListenedOn(request.listenedOn());
        ReviewTargetType type = request.type();
        if (type == ReviewTargetType.ARTIST) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "아티스트는 들은 기록에 쓸 수 없습니다.");
        }
        Long targetId = type == ReviewTargetType.ALBUM
                ? albumService.findOrCreate(request.itunesId()).getId()
                : songService.findOrCreate(request.itunesId()).getId();
        return transactionTemplate.execute(status -> save(userId, type, targetId, request));
    }

    private ListenCreateResponseDto save(Long userId, ReviewTargetType type, Long targetId, ListenRequestDto request) {
        User user = userRepository.getReferenceById(userId);
        LocalDate listenedOn = request.listenedOn();
        LocalDateTime now = LocalDateTime.now();
        Listen listen;
        if (type == ReviewTargetType.ALBUM) {
            if (listenRepository.existsByUserIdAndAlbumIdAndListenedOn(userId, targetId, listenedOn)) {
                throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
            }
            listen = Listen.ofAlbum(user, albumRepository.getReferenceById(targetId), listenedOn,
                    request.relisten(), now);
        } else {
            if (listenRepository.existsByUserIdAndSongIdAndListenedOn(userId, targetId, listenedOn)) {
                throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
            }
            listen = Listen.ofSong(user, songRepository.getReferenceById(targetId), listenedOn,
                    request.relisten(), now);
        }

        Listen saved = persist(listen);
        boolean removed = removeFromListenLater(userId, type, targetId);
        return new ListenCreateResponseDto(ListenResponseDto.from(saved), removed);
    }

    private Listen persist(Listen listen) {
        try {
            return listenRepository.saveAndFlush(listen);
        } catch (DataIntegrityViolationException e) {
            // 동시에 들어온 같은 날 기록은 위 확인을 통과하므로 부분 유니크 제약 위반으로 판별
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
        }
    }

    // 리뷰 작성과 같은 트랜잭션에서만 호출. 같은 날 기록이 이미 있으면 건너뛰고, 동시 삽입 충돌도 트랜잭션을 중단시키지 않고 무시
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordWithReview(Long userId, ReviewTargetType type, Long targetId, LocalDate listenedOn,
            boolean relisten) {
        LocalDateTime now = LocalDateTime.now();
        if (type == ReviewTargetType.ALBUM) {
            listenRepository.insertAlbumIfAbsent(userId, targetId, listenedOn, relisten, now);
        } else {
            listenRepository.insertSongIfAbsent(userId, targetId, listenedOn, relisten, now);
        }
        removeFromListenLater(userId, type, targetId);
    }

    @Transactional
    public ListenResponseDto update(Long id, Long userId, ListenUpdateRequestDto request) {
        Listen listen = findListen(id);
        validateWriter(listen, userId);
        validateListenedOn(request.listenedOn());

        if (!request.listenedOn().equals(listen.getListenedOn()) && existsSameDay(listen, request.listenedOn())) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
        }
        listen.update(request.listenedOn(), request.relisten());
        try {
            listenRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_MESSAGE);
        }
        return ListenResponseDto.from(listen);
    }

    // 개인 기록이라 소프트 삭제 없이 실제로 삭제
    @Transactional
    public void delete(Long id, Long userId) {
        Listen listen = findListen(id);
        validateWriter(listen, userId);
        listenRepository.delete(listen);
    }

    public Page<DiaryEntryResponseDto> getDiary(Long userId, int page, int size) {
        requireActiveUser(userId);
        Page<Listen> listens = listenRepository.findDiaryPage(userId,
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE)));

        // 현재 리뷰는 곡 묶음과 앨범 묶음으로 한 번씩만 조회
        List<Long> songIds = listens.stream().map(Listen::getSong).filter(Objects::nonNull)
                .map(Song::getId).distinct().toList();
        List<Long> albumIds = listens.stream().map(Listen::getAlbum).filter(Objects::nonNull)
                .map(Album::getId).distinct().toList();
        Map<Long, ListenedReview> bySong = songIds.isEmpty() ? Map.of()
                : indexByTarget(reviewRepository.findListenedBySongIds(userId, songIds));
        Map<Long, ListenedReview> byAlbum = albumIds.isEmpty() ? Map.of()
                : indexByTarget(reviewRepository.findListenedByAlbumIds(userId, albumIds));

        return listens.map(listen -> DiaryEntryResponseDto.of(listen, listen.getAlbum() != null
                ? byAlbum.get(listen.getAlbum().getId())
                : bySong.get(listen.getSong().getId())));
    }

    // 곡·앨범 하나에 대한 사용자의 기록 수와 마지막 날짜
    public ListenStats statsOfSong(Long userId, Long songId) {
        return listenRepository.findStatsBySong(userId, songId);
    }

    public ListenStats statsOfAlbum(Long userId, Long albumId) {
        return listenRepository.findStatsByAlbum(userId, albumId);
    }

    // 1900-01-01 이상, 오늘(한국 시간) 이하만 허용. 외부 호출과 저장 전에 먼저 거름
    public void validateListenedOn(LocalDate listenedOn) {
        if (listenedOn == null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "들은 날짜를 입력해주세요.");
        }
        if (listenedOn.isBefore(EARLIEST_LISTENED_ON) || listenedOn.isAfter(LocalDate.now(clock))) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "들은 날짜는 1900년 1월 1일부터 오늘까지만 입력할 수 있습니다.");
        }
    }

    private Map<Long, ListenedReview> indexByTarget(Collection<ListenedReview> reviews) {
        // 살아 있는 리뷰는 사용자·대상당 하나라 키가 겹치지 않음
        return reviews.stream().collect(Collectors.toMap(ListenedReview::targetId, Function.identity()));
    }

    private boolean removeFromListenLater(Long userId, ReviewTargetType type, Long targetId) {
        int removed = type == ReviewTargetType.ALBUM
                ? listenLaterRepository.deleteByUserIdAndAlbumId(userId, targetId)
                : listenLaterRepository.deleteByUserIdAndSongId(userId, targetId);
        return removed > 0;
    }

    private boolean existsSameDay(Listen listen, LocalDate listenedOn) {
        Long userId = listen.getUser().getId();
        return listen.getAlbum() != null
                ? listenRepository.existsByUserIdAndAlbumIdAndListenedOn(userId, listen.getAlbum().getId(), listenedOn)
                : listenRepository.existsByUserIdAndSongIdAndListenedOn(userId, listen.getSong().getId(), listenedOn);
    }

    private Listen findListen(Long id) {
        return listenRepository.findDetailById(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 기록이 없습니다."));
    }

    private void validateWriter(Listen listen, Long userId) {
        if (!listen.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "기록한 사람만 수정하거나 삭제할 수 있습니다.");
        }
    }

    // 탈퇴했거나 없는 사용자는 구분하지 않고 같은 404
    private void requireActiveUser(Long userId) {
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
    }
}
