package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistStatusResponseDto;
import io.github.haengguk.wavespace.dto.ListenLaterItemResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;

// 나중에 듣기(이전 보관함). 담기와 빼기 모두 멱등
@Service
@Transactional(readOnly = true)
public class ListenLaterService {

    public static final int MAX_ITEMS = 1000;
    private static final int MAX_PAGE_SIZE = 50;

    private final ListenLaterRepository listenLaterRepository;
    private final UserRepository userRepository;
    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;
    private final SongService songService;
    private final AlbumService albumService;
    private final ArtistMediaResolver artistMedia;
    private final TransactionTemplate transactionTemplate;

    public ListenLaterService(ListenLaterRepository listenLaterRepository, UserRepository userRepository,
            SongRepository songRepository, AlbumRepository albumRepository, ArtistRepository artistRepository,
            SongService songService, AlbumService albumService, ArtistMediaResolver artistMedia,
            TransactionTemplate transactionTemplate) {
        this.listenLaterRepository = listenLaterRepository;
        this.userRepository = userRepository;
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
        this.songService = songService;
        this.albumService = albumService;
        this.artistMedia = artistMedia;
        this.transactionTemplate = transactionTemplate;
    }

    // 저장 안 된 곡·앨범도 담을 수 있도록 조회·생성(외부 호출 포함)은 트랜잭션 밖에서 끝내고 저장만 트랜잭션으로 묶음.
    // 아티스트는 화면을 열 때 프로필 조회가 등록하므로 등록된 아티스트만 허용
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void add(Long userId, ReviewTargetType type, Long itunesId) {
        validateItunesId(itunesId);
        Long targetId = switch (type) {
            case SONG -> songService.findOrCreate(itunesId).getId();
            case ALBUM -> albumService.findOrCreate(itunesId).getId();
            case ARTIST -> artistRepository.findByItunesArtistId(itunesId)
                    .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "아티스트 정보를 아직 확인하지 못했습니다."))
                    .getId();
        };
        transactionTemplate.executeWithoutResult(status -> insert(userId, type, targetId));
    }

    // 이미 담겨 있으면 한도에 걸려도 그대로 성공. 동시 요청은 유니크 충돌 무시로 처리하고, 한도는 동시 요청에서 몇 개 넘을 수 있음
    private void insert(Long userId, ReviewTargetType type, Long targetId) {
        boolean exists = switch (type) {
            case SONG -> listenLaterRepository.existsBySongIdAndUserId(targetId, userId);
            case ALBUM -> listenLaterRepository.existsByAlbumIdAndUserId(targetId, userId);
            case ARTIST -> listenLaterRepository.existsByArtistIdAndUserId(targetId, userId);
        };
        if (exists) {
            return;
        }
        if (listenLaterRepository.countByUserId(userId) >= MAX_ITEMS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "나중에 듣기는 최대 " + MAX_ITEMS + "개까지 담을 수 있습니다.");
        }
        LocalDateTime now = LocalDateTime.now();
        switch (type) {
            case SONG -> listenLaterRepository.insertSongIfAbsent(userId, targetId, now);
            case ALBUM -> listenLaterRepository.insertAlbumIfAbsent(userId, targetId, now);
            case ARTIST -> listenLaterRepository.insertArtistIfAbsent(userId, targetId, now);
        }
    }

    // 저장되지 않은 대상은 담긴 적이 없으므로 외부 조회 없이 그대로 성공
    @Transactional
    public void remove(Long userId, ReviewTargetType type, Long itunesId) {
        validateItunesId(itunesId);
        switch (type) {
            case SONG -> songRepository.findByItunesTrackId(itunesId)
                    .ifPresent(song -> listenLaterRepository.deleteByUserIdAndSongId(userId, song.getId()));
            case ALBUM -> albumRepository.findByItunesCollectionId(itunesId)
                    .ifPresent(album -> listenLaterRepository.deleteByUserIdAndAlbumId(userId, album.getId()));
            case ARTIST -> artistRepository.findByItunesArtistId(itunesId)
                    .ifPresent(artist -> listenLaterRepository.deleteByUserIdAndArtistId(userId, artist.getId()));
        }
    }

    // 아티스트 화면의 내 상태. 아직 등록되지 않은 아티스트는 담긴 적이 없음
    public ArtistStatusResponseDto getArtistStatus(Long userId, Long itunesArtistId) {
        validateItunesId(itunesArtistId);
        boolean listenLater = artistRepository.findByItunesArtistId(itunesArtistId)
                .map(artist -> listenLaterRepository.existsByArtistIdAndUserId(artist.getId(), userId))
                .orElse(false);
        return new ArtistStatusResponseDto(listenLater);
    }

    public Page<ListenLaterItemResponseDto> getListenLater(Long userId, int page, int size) {
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        return listenLaterRepository
                .findPageByUserId(userId, PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE)))
                .map(item -> ListenLaterItemResponseDto.from(item, artistMedia.image(item.getArtist())));
    }

    private void validateItunesId(Long itunesId) {
        if (itunesId == null || itunesId <= 0) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "곡·앨범·아티스트 번호가 올바르지 않습니다.");
        }
    }
}
