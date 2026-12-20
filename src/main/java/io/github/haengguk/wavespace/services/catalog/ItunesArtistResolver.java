package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.services.ItunesClient;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

// artists에 없는 아티스트를 iTunes로 확인해 등록. 공연 조회, 아티스트 평가, 디깅이 같은 규칙을 쓰도록 분리.
// 이름은 주소 값이 아니라 iTunes가 돌려준 표기만 사용. 아무 ID에 아무 이름이나 붙는 것 방지
@Service
public class ItunesArtistResolver {

    private final ItunesClient itunesClient;
    private final ArtistRegistrar registrar;

    public ItunesArtistResolver(ItunesClient itunesClient, ArtistRegistrar registrar) {
        this.itunesClient = itunesClient;
        this.registrar = registrar;
    }

    // 확인한 아티스트 ID와 이번에 새로 등록했는지 여부
    public record Resolved(Long itunesArtistId, boolean created) {
    }

    // 확인하지 못하면 빈 값. iTunes 호출 실패는 호출자가 처리하도록 그대로 전달.
    // 앨범 탭과 같은 검색이라 캐시를 같이 씀. 외부 호출이 있어 트랜잭션 밖에서만 실행
    @Transactional(propagation = Propagation.NEVER)
    public Optional<Resolved> registerFromItunes(String artistName, Long itunesArtistId) {
        if (artistName == null || artistName.isBlank()) {
            return Optional.empty();
        }
        List<ItunesResultDto> albums = itunesClient.searchAlbums(artistName);
        Optional<ItunesResultDto> found = itunesArtistId != null
                ? representative(albums.stream().filter(album -> itunesArtistId.equals(album.getArtistId())).toList())
                : uniqueByName(albums, artistName);
        return found.map(album -> new Resolved(album.getArtistId(),
                register(album.getArtistId(), album.getArtistName())));
    }

    // 이름 없이 ID만 아는 경우(디깅을 시작한 아티스트). 확인하지 못했을 때와 호출 실패의 처리는 위와 같음
    @Transactional(propagation = Propagation.NEVER)
    public Optional<Resolved> registerById(Long itunesArtistId) {
        return itunesClient.lookupArtist(itunesArtistId)
                .map(ItunesResultDto::getArtistName)
                .filter(name -> !name.isBlank())
                .map(name -> new Resolved(itunesArtistId, register(itunesArtistId, name)));
    }

    private boolean register(Long artistId, String name) {
        try {
            return registrar.registerArtist(artistId, name);
        } catch (DataIntegrityViolationException e) {
            // 같은 아티스트를 동시에 연 다른 요청이 먼저 등록
            return false;
        }
    }

    // 협업 앨범은 "A & B"처럼 표기가 달라지므로 가장 많이 나온 표기를 아티스트 이름으로 사용
    private Optional<ItunesResultDto> representative(List<ItunesResultDto> albums) {
        Map<String, Long> counts = albums.stream()
                .map(ItunesResultDto::getArtistName)
                .filter(Objects::nonNull)
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        return albums.stream()
                .filter(album -> album.getArtistName() != null)
                .max(Comparator.comparingLong((ItunesResultDto album) -> counts.get(album.getArtistName()))
                        .thenComparing(album -> -album.getArtistName().length()));
    }

    // ID 없이 이름만 왔을 때는 같은 이름의 아티스트가 하나뿐일 때만 등록
    private Optional<ItunesResultDto> uniqueByName(List<ItunesResultDto> albums, String artistName) {
        String normalized = ArtistNames.normalize(artistName);
        List<ItunesResultDto> sameName = albums.stream()
                .filter(album -> album.getArtistId() != null && album.getArtistName() != null)
                .filter(album -> !normalized.isEmpty() && normalized.equals(ArtistNames.normalize(album.getArtistName())))
                .toList();
        if (sameName.stream().map(ItunesResultDto::getArtistId).distinct().count() != 1) {
            return Optional.empty();
        }
        return Optional.of(sameName.get(0));
    }
}
