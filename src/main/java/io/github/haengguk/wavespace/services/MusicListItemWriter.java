package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.MusicListItemResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListItem;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.MusicListItemRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// iTunes 조회가 끝난 뒤 항목 추가만 짧은 트랜잭션으로 반영
@Service
public class MusicListItemWriter {

    private final MusicListRepository musicListRepository;
    private final MusicListItemRepository musicListItemRepository;
    private final ArtistMediaResolver artistMedia;

    public MusicListItemWriter(MusicListRepository musicListRepository,
            MusicListItemRepository musicListItemRepository, ArtistMediaResolver artistMedia) {
        this.musicListRepository = musicListRepository;
        this.musicListItemRepository = musicListItemRepository;
        this.artistMedia = artistMedia;
    }

    // 리스트 행 잠금으로 동시 추가가 같은 위치를 받거나 100개 제한을 넘지 않게 함. song·album·artist 중 하나만 채워 호출
    @Transactional
    public MusicListItemResponseDto append(Long listId, Long userId, Song song, Album album, Artist artist,
            String note) {
        MusicList list = musicListRepository.findByIdForUpdate(listId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 리스트가 없습니다."));
        if (!list.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "리스트 작성자만 수정하거나 삭제할 수 있습니다.");
        }
        if (list.getItemCount() >= MusicList.MAX_ITEMS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "항목은 최대 " + MusicList.MAX_ITEMS + "개까지 담을 수 있습니다.");
        }
        boolean duplicated;
        if (artist != null) {
            duplicated = musicListItemRepository.existsByListIdAndArtistId(listId, artist.getId());
        } else if (song != null) {
            duplicated = musicListItemRepository.existsByListIdAndSongId(listId, song.getId());
        } else {
            duplicated = musicListItemRepository.existsByListIdAndAlbumId(listId, album.getId());
        }
        if (duplicated) {
            throw new BusinessException(ErrorCode.CONFLICT, "이미 리스트에 담긴 항목입니다.");
        }

        int position = musicListItemRepository.findMaxPosition(listId) + 1;
        MusicListItem item;
        if (artist != null) {
            item = MusicListItem.ofArtist(list, position, artist, note);
        } else if (song != null) {
            item = MusicListItem.ofSong(list, position, song, note);
        } else {
            item = MusicListItem.ofAlbum(list, position, album, note);
        }
        MusicListItem saved = musicListItemRepository.saveAndFlush(item);
        list.changeItemCount(list.getItemCount() + 1);
        return MusicListItemResponseDto.from(saved, artistMedia.image(saved.getArtist()));
    }
}
