package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;

import java.util.List;

// 앨범 lookup(entity=song) 한 번의 결과. 캐시에 보관되므로 수정하지 않고 읽기만 사용
public record ItunesAlbumLookup(ItunesResultDto album, List<ItunesResultDto> tracks) {

    public ItunesAlbumLookup {
        tracks = List.copyOf(tracks);
    }
}
