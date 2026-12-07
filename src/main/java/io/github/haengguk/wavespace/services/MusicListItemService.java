package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.MusicListItemRequestDto;
import io.github.haengguk.wavespace.dto.MusicListItemResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MusicListItemService {

    private final MusicListRepository musicListRepository;
    private final SongService songService;
    private final AlbumService albumService;
    private final MusicListItemWriter musicListItemWriter;
    private final ArtistRepository artistRepository;

    public MusicListItemService(MusicListRepository musicListRepository, SongService songService,
            AlbumService albumService, MusicListItemWriter musicListItemWriter, ArtistRepository artistRepository) {
        this.musicListRepository = musicListRepository;
        this.songService = songService;
        this.albumService = albumService;
        this.musicListItemWriter = musicListItemWriter;
        this.artistRepository = artistRepository;
    }

    // iTunes 조회 중 DB 커넥션을 잡지 않도록 트랜잭션 밖에서 실행. 권한을 먼저 확인해 남의 리스트에는 외부 호출 생략
    @Transactional(propagation = Propagation.NEVER)
    public MusicListItemResponseDto addItem(Long listId, Long userId, MusicListItemRequestDto request) {
        if (request == null || request.type() == null || request.itunesId() == null || request.itunesId() <= 0) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "종류와 대상 번호가 필요합니다.");
        }
        String note = MusicListNotes.normalize(request.note());

        Long ownerId = musicListRepository.findOwnerIdById(listId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 리스트가 없습니다."));
        if (!ownerId.equals(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "리스트 작성자만 수정하거나 삭제할 수 있습니다.");
        }

        return switch (request.type()) {
            case SONG -> musicListItemWriter.append(listId, userId, songService.findOrCreate(request.itunesId()),
                    null, null, note);
            case ALBUM -> musicListItemWriter.append(listId, userId, null,
                    albumService.findOrCreate(request.itunesId()), null, note);
            case ARTIST -> musicListItemWriter.append(listId, userId, null, null,
                    findKnownArtist(request.itunesId()), note);
        };
    }

    // 아티스트 화면을 열 때 프로필 조회가 iTunes로 확인해 등록하므로 등록된 아티스트만 허용
    private Artist findKnownArtist(Long itunesArtistId) {
        return artistRepository.findByItunesArtistId(itunesArtistId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "아티스트 정보를 아직 확인하지 못했습니다."));
    }
}
