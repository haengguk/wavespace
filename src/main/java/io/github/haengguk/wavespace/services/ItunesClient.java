package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Collectors;

// iTunes 호출만 담당한다. 반환값은 캐시에 보관되므로 호출자는 수정하지 않고 복사해서 써야 한다.
@Component
public class ItunesClient {

    private static final String SERVICE_NAME = "iTunes";
    private static final int SEARCH_LIMIT = 50;
    private static final int ALBUM_LIMIT = 10;
    private static final int ARTIST_LIMIT = 5;
    // lookup 한 번에 묶어 보내는 ID 수
    public static final int LOOKUP_BATCH_SIZE = 50;
    // lookup 한 번에 보낼 수 있는 ID 수의 상한. 응답이 느려져 사용자가 기다리지 않는 재검증에서만 사용
    public static final int MAX_LOOKUP_SIZE = 200;
    // 아티스트 최근 앨범 lookup 한 번에 묶는 아티스트 수. limit는 아티스트마다 적용
    public static final int ARTIST_LOOKUP_BATCH_SIZE = 10;
    // sort=recent도 오래된 앨범이 앞에 섞여 오므로 아티스트당 넉넉히
    private static final int RECENT_ALBUM_LIMIT = 25;
    // 아티스트 화면 앨범 목록. lookup limit의 최댓값
    private static final int ARTIST_ALBUM_LIMIT = 200;
    // 아티스트 인기 곡 전체 화면. 그 뒤로는 컴필레이션 중복이 대부분
    // iTunes가 한 번에 주는 최대치
    private static final int ARTIST_SONG_LIMIT = 200;
    // 같은 곡이 다른 음반으로 겹쳐 오므로 디깅 대표곡 10곡보다 넉넉히. limit는 아티스트마다 적용
    private static final int ARTIST_TOP_TRACK_LIMIT = 25;

    private final RestClient restClient;

    public ItunesClient(RestClient.Builder builder) {
        MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter();
        converter.setSupportedMediaTypes(
                Arrays.asList(MediaType.APPLICATION_JSON, MediaType.valueOf("text/javascript")));

        this.restClient = builder
                .baseUrl("https://itunes.apple.com")
                .messageConverters(converters -> converters.add(converter))
                .build();
    }

    @Cacheable(cacheNames = CacheConfig.ITUNES_SEARCH,
            key = "#term.trim().toLowerCase() + '|' + (#type == null ? '' : #type.toLowerCase())")
    public List<ItunesResultDto> search(String term, String type) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder
                            .path("/search")
                            .queryParam("term", term)
                            .queryParam("media", "music")
                            .queryParam("entity", "song")
                            .queryParam("limit", SEARCH_LIMIT);

                    if ("song".equalsIgnoreCase(type)) {
                        uriBuilder.queryParam("attribute", "songTerm");
                    } else if ("artist".equalsIgnoreCase(type)) {
                        uriBuilder.queryParam("attribute", "artistTerm");
                    }

                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class));

        return resultsOf(response);
    }

    // 아티스트 화면의 앨범 조회와 공연 조회가 동시에 같은 이름을 찾으므로 한 번만 호출
    @Cacheable(cacheNames = CacheConfig.ITUNES_ALBUMS, key = "#artistName.trim().toLowerCase()", sync = true)
    public List<ItunesResultDto> searchAlbums(String artistName) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search")
                        .queryParam("term", artistName)
                        .queryParam("entity", "album")
                        .queryParam("limit", ALBUM_LIMIT)
                        .build())
                .retrieve()
                .body(ItunesResponseDto.class));

        return resultsOf(response);
    }

    // 한글 이름으로도 찾음('빈지노' → Beenzino). 이름이 비슷한 다른 아티스트도 섞여 오므로 같은 사람인지는 호출자가 확인
    @Cacheable(cacheNames = CacheConfig.ITUNES_ARTISTS, key = "#term.trim().toLowerCase()")
    public List<ItunesResultDto> searchArtists(String term) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/search")
                        .queryParam("term", term)
                        .queryParam("media", "music")
                        .queryParam("entity", "musicArtist")
                        .queryParam("limit", ARTIST_LIMIT)
                        .build())
                .retrieve()
                .body(ItunesResponseDto.class));

        return resultsOf(response);
    }

    // 아티스트 ID로 그 아티스트의 앨범 전체 조회. 이름 검색은 제목만 같은 남의 앨범이 섞이고 상위 몇 개만 와서 목록이 빔
    @Cacheable(cacheNames = CacheConfig.ITUNES_ARTIST_ALBUMS, key = "#artistId + '|' + (#country == null ? '' : #country)")
    public List<ItunesResultDto> lookupArtistAlbums(Long artistId, String country) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup")
                            .queryParam("id", artistId)
                            .queryParam("entity", "album")
                            .queryParam("limit", ARTIST_ALBUM_LIMIT);
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class));

        // 첫 항목은 아티스트 자신이므로 앨범만 남김
        return resultsOf(response).stream()
                .filter(result -> "collection".equals(result.getWrapperType()))
                .toList();
    }

    // 아티스트 화면의 인기 곡 목록. 기본 스토어는 대표곡이 앞에 옴. 아티스트 자신도 첫 항목으로 섞여 오므로 곡 거르기는 호출자 몫
    @Cacheable(cacheNames = CacheConfig.ITUNES_ARTIST_SONGS, key = "#artistId + '|' + (#country == null ? '' : #country)")
    public List<ItunesResultDto> lookupArtistSongs(Long artistId, String country) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup")
                            .queryParam("id", artistId)
                            .queryParam("entity", "song")
                            .queryParam("limit", ARTIST_SONG_LIMIT);
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class));

        return resultsOf(response);
    }

    // 앨범 정보와 수록곡이 한 번에 오므로 호출 한 번으로 처리. 못 찾은 결과는 캐시하지 않음
    @Cacheable(cacheNames = CacheConfig.ITUNES_ALBUM, key = "#collectionId", unless = "#result == null")
    public Optional<ItunesAlbumLookup> lookupAlbum(Long collectionId) {
        Optional<ItunesAlbumLookup> album = lookupAlbumInStore(collectionId, null);
        if (album.isPresent()) {
            return album;
        }
        return lookupAlbumInStore(collectionId, "KR");
    }

    // 곡 생성 때 한 번만 호출되므로 캐시하지 않는다.
    // KR 스토어는 곡 검색이 뮤직비디오만 돌려주므로 기본 스토어를 먼저 보고, 이전에 저장된 KR 항목은 KR로 보완 조회
    public Optional<ItunesResultDto> lookup(Long trackId) {
        return lookupInStores(trackId, result -> trackId.equals(result.getTrackId()));
    }

    // 처음 보는 아티스트를 등록할 때 한 번만 호출되므로 캐시하지 않음. 앨범 ID를 넣으면 앨범이 오므로 아티스트 항목만 인정
    public Optional<ItunesResultDto> lookupArtist(Long artistId) {
        return lookupInStores(artistId, result -> "artist".equals(result.getWrapperType())
                && artistId.equals(result.getArtistId()));
    }

    // 배치 전용이다. 호출 제한(Retry-After)을 호출자가 처리할 수 있도록 HTTP 오류를 감싸지 않고 그대로 던진다.
    public List<ItunesResultDto> lookupMany(List<Long> ids, String country) {
        if (ids.isEmpty()) {
            return List.of();
        }
        if (ids.size() > MAX_LOOKUP_SIZE) {
            throw new IllegalArgumentException("한 번에 조회할 수 있는 곡은 " + MAX_LOOKUP_SIZE + "개까지입니다.");
        }
        String joined = ids.stream().map(String::valueOf).collect(Collectors.joining(","));
        ItunesResponseDto response = restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup").queryParam("id", joined);
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class);
        return resultsOf(response);
    }

    // 신보 수집 배치 전용. 호출 제한 처리를 위해 HTTP 오류를 감싸지 않음
    public List<ItunesResultDto> lookupRecentAlbums(List<Long> artistIds, String country) {
        if (artistIds.isEmpty()) {
            return List.of();
        }
        if (artistIds.size() > ARTIST_LOOKUP_BATCH_SIZE) {
            throw new IllegalArgumentException("한 번에 조회할 수 있는 아티스트는 " + ARTIST_LOOKUP_BATCH_SIZE + "명까지입니다.");
        }
        String joined = artistIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        ItunesResponseDto response = restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup")
                            .queryParam("id", joined)
                            .queryParam("entity", "album")
                            .queryParam("sort", "recent")
                            .queryParam("limit", RECENT_ALBUM_LIMIT);
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class);
        return resultsOf(response);
    }

    // 디깅 대표곡 수집 배치 전용. 응답 순서(기본 스토어는 대표곡이 앞)를 그대로 돌려줌.
    // 아티스트 항목도 섞여 오므로 곡 거르기는 호출자 몫. 호출 제한 처리를 위해 HTTP 오류를 감싸지 않음
    public List<ItunesResultDto> lookupArtistTopTracks(List<Long> artistIds, String country) {
        if (artistIds.isEmpty()) {
            return List.of();
        }
        if (artistIds.size() > ARTIST_LOOKUP_BATCH_SIZE) {
            throw new IllegalArgumentException("한 번에 조회할 수 있는 아티스트는 " + ARTIST_LOOKUP_BATCH_SIZE + "명까지입니다.");
        }
        String joined = artistIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        ItunesResponseDto response = restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup")
                            .queryParam("id", joined)
                            .queryParam("entity", "song")
                            .queryParam("limit", ARTIST_TOP_TRACK_LIMIT);
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class);
        return resultsOf(response);
    }

    private Optional<ItunesResultDto> lookupInStores(Long id, Predicate<ItunesResultDto> wanted) {
        return lookupInStore(id, null, wanted).or(() -> lookupInStore(id, "KR", wanted));
    }

    private Optional<ItunesResultDto> lookupInStore(Long id, String country, Predicate<ItunesResultDto> wanted) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup").queryParam("id", id);
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class));

        return resultsOf(response).stream().filter(wanted).findFirst();
    }

    private Optional<ItunesAlbumLookup> lookupAlbumInStore(Long collectionId, String country) {
        ItunesResponseDto response = call(() -> restClient.get()
                .uri(uriBuilder -> {
                    uriBuilder.path("/lookup").queryParam("id", collectionId).queryParam("entity", "song");
                    if (country != null) {
                        uriBuilder.queryParam("country", country);
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .body(ItunesResponseDto.class));

        List<ItunesResultDto> results = resultsOf(response);
        Optional<ItunesResultDto> album = results.stream()
                .filter(result -> "collection".equals(result.getWrapperType())
                        && collectionId.equals(result.getCollectionId()))
                .findFirst();
        return album.map(found -> new ItunesAlbumLookup(found, results.stream()
                .filter(result -> "track".equals(result.getWrapperType())
                        && result.getTrackId() != null
                        && collectionId.equals(result.getCollectionId()))
                .toList()));
    }

    private List<ItunesResultDto> resultsOf(ItunesResponseDto response) {
        if (response == null || response.getResults() == null) {
            return List.of();
        }
        return List.copyOf(response.getResults());
    }

    private ItunesResponseDto call(Supplier<ItunesResponseDto> request) {
        try {
            return request.get();
        } catch (RestClientException e) {
            throw ExternalApiErrors.toBusinessException(SERVICE_NAME, e);
        }
    }
}
