package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@SpringJUnitConfig(ExternalApiClientTests.TestConfig.class)
class ExternalApiClientTests {

    private static final String API_KEY = "secret-youtube-key";
    private static final String ITUNES_RESULT = """
            {"resultCount":1,"results":[{"trackId":11,"trackName":"Song","artistName":"Artist"}]}
            """;
    private static final String YOUTUBE_RESULT = """
            {"items":[{"id":{"videoId":"abc123"}}]}
            """;

    @Configuration
    @Import(CacheConfig.class)
    static class TestConfig {

        @Bean("itunesBuilder")
        RestClient.Builder itunesBuilder() {
            return RestClient.builder();
        }

        @Bean("youtubeBuilder")
        RestClient.Builder youtubeBuilder() {
            return RestClient.builder();
        }

        @Bean
        MockRestServiceServer itunesServer(@Qualifier("itunesBuilder") RestClient.Builder builder) {
            return MockRestServiceServer.bindTo(builder).build();
        }

        @Bean
        MockRestServiceServer youtubeServer(@Qualifier("youtubeBuilder") RestClient.Builder builder) {
            return MockRestServiceServer.bindTo(builder).build();
        }

        @Bean
        ItunesClient itunesClient(@Qualifier("itunesBuilder") RestClient.Builder builder,
                @Qualifier("itunesServer") MockRestServiceServer server) {
            return new ItunesClient(builder);
        }

        @Bean
        YoutubeService youtubeService(@Qualifier("youtubeBuilder") RestClient.Builder builder,
                @Qualifier("youtubeServer") MockRestServiceServer server) {
            return new YoutubeService(builder, API_KEY);
        }
    }

    @Autowired
    private ItunesClient itunesClient;
    @Autowired
    private YoutubeService youtubeService;
    @Autowired
    @Qualifier("itunesServer")
    private MockRestServiceServer itunesServer;
    @Autowired
    @Qualifier("youtubeServer")
    private MockRestServiceServer youtubeServer;
    @Autowired
    private CacheManager cacheManager;

    @BeforeEach
    void reset() {
        itunesServer.reset();
        youtubeServer.reset();
        cacheManager.getCacheNames().forEach(name -> cacheManager.getCache(name).clear());
    }

    @Test
    void iTunes_검색은_뮤직비디오가_아닌_곡만_요청한다() {
        itunesServer.expect(once(), requestTo(containsString("/search")))
                .andExpect(queryParam("entity", "song"))
                .andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("country"))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        itunesClient.search("artist", "song");

        itunesServer.verify();
    }

    @Test
    void 아티스트_앨범은_아티스트_ID로_조회하고_아티스트_항목은_뺀다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("id", "512633"))
                .andExpect(queryParam("entity", "album"))
                .andExpect(queryParam("limit", "200"))
                .andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("country"))
                .andRespond(withSuccess("""
                        {"resultCount":2,"results":[
                          {"wrapperType":"artist","artistId":512633,"artistName":"Oasis"},
                          {"wrapperType":"collection","artistId":512633,"collectionId":7,"collectionName":"Be Here Now"}]}
                        """, MediaType.APPLICATION_JSON));

        List<ItunesResultDto> albums = itunesClient.lookupArtistAlbums(512633L, null);

        assertThat(albums).extracting(ItunesResultDto::getCollectionId).containsExactly(7L);
        itunesServer.verify();
    }

    @Test
    void iTunes_검색은_최대_50건만_요청한다() {
        itunesServer.expect(once(), requestTo(containsString("/search")))
                .andExpect(queryParam("limit", "50"))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        List<ItunesResultDto> results = itunesClient.search("artist", "song");

        assertThat(results).hasSize(1);
        itunesServer.verify();
    }

    @Test
    void 같은_검색어는_대소문자와_공백이_달라도_한_번만_요청한다() {
        itunesServer.expect(once(), method(HttpMethod.GET))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        itunesClient.search("Oasis", "song");
        List<ItunesResultDto> second = itunesClient.search("  oasis ", "SONG");

        assertThat(second).hasSize(1);
        itunesServer.verify();
    }

    @Test
    void 아티스트_이름_검색은_아티스트만_요청하고_한_번_찾은_이름은_다시_요청하지_않는다() {
        itunesServer.expect(once(), requestTo(containsString("/search")))
                .andExpect(queryParam("entity", "musicArtist"))
                .andExpect(queryParam("limit", "5"))
                .andExpect(request -> assertThat(request.getURI().getQuery()).contains("term=빈지노"))
                .andRespond(withSuccess("""
                        {"resultCount":1,"results":[{"wrapperType":"artist","artistId":526024054,"artistName":"Beenzino"}]}
                        """, MediaType.APPLICATION_JSON));

        itunesClient.searchArtists("빈지노");

        assertThat(itunesClient.searchArtists(" 빈지노 ")).extracting(ItunesResultDto::getArtistName)
                .containsExactly("Beenzino");
        itunesServer.verify();
    }

    @Test
    void 실패한_iTunes_응답은_캐시하지_않는다() {
        itunesServer.expect(once(), method(HttpMethod.GET)).andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));
        itunesServer.expect(once(), method(HttpMethod.GET))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> itunesClient.search("oasis", null))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.EXTERNAL_API_ERROR);
        assertThat(itunesClient.search("oasis", null)).hasSize(1);
        itunesServer.verify();
    }

    @Test
    void 호출_제한과_일시_장애는_503으로_구분한다() {
        for (HttpStatus status : List.of(HttpStatus.FORBIDDEN, HttpStatus.TOO_MANY_REQUESTS,
                HttpStatus.SERVICE_UNAVAILABLE)) {
            itunesServer.reset();
            itunesServer.expect(once(), method(HttpMethod.GET)).andRespond(withStatus(status));

            assertThatThrownBy(() -> itunesClient.search("limit-" + status.value(), null))
                    .isInstanceOf(BusinessException.class)
                    .hasFieldOrPropertyWithValue("errorCode", ErrorCode.EXTERNAL_API_UNAVAILABLE);
        }
    }

    @Test
    void 연결_실패는_503으로_구분한다() {
        itunesServer.expect(once(), method(HttpMethod.GET)).andRespond(withException(new IOException("refused")));

        assertThatThrownBy(() -> itunesClient.lookup(11L))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.EXTERNAL_API_UNAVAILABLE);
    }

    @Test
    void 조회_결과에_같은_ID의_곡이_없으면_기본_스토어와_KR_스토어를_모두_확인하고_비어_있다() {
        itunesServer.expect(times(2), method(HttpMethod.GET))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        Optional<ItunesResultDto> result = itunesClient.lookup(999L);

        assertThat(result).isEmpty();
        itunesServer.verify();
    }

    @Test
    void 곡_조회는_기본_스토어에서_찾으면_KR_스토어를_부르지_않는다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("id", "11"))
                .andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("country"))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookup(11L)).isPresent();
        itunesServer.verify();
    }

    @Test
    void 곡_조회는_기본_스토어에_없으면_KR_스토어로_보완_조회한다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andRespond(withSuccess("{\"resultCount\":0,\"results\":[]}", MediaType.APPLICATION_JSON));
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("country", "KR"))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookup(11L)).isPresent();
        itunesServer.verify();
    }

    @Test
    void 아티스트_조회는_아티스트_항목만_인정하고_기본_스토어에_없으면_KR_스토어를_본다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("id", "11"))
                .andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("country"))
                .andRespond(withSuccess("""
                        {"resultCount":1,"results":[
                          {"wrapperType":"collection","artistId":22,"collectionId":11,"artistName":"앨범 주인"}]}
                        """, MediaType.APPLICATION_JSON));
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("country", "KR"))
                .andRespond(withSuccess("""
                        {"resultCount":1,"results":[{"wrapperType":"artist","artistId":11,"artistName":"국내 가수"}]}
                        """, MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookupArtist(11L)).map(ItunesResultDto::getArtistName).contains("국내 가수");
        itunesServer.verify();
    }

    @Test
    void 아티스트_최근_앨범은_여러_ID를_묶어_최신순으로_요청한다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("id", "11,22"))
                .andExpect(queryParam("entity", "album"))
                .andExpect(queryParam("sort", "recent"))
                .andExpect(queryParam("country", "KR"))
                .andRespond(withSuccess(ITUNES_RESULT, MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookupRecentAlbums(List.of(11L, 22L), "KR")).isNotEmpty();
        itunesServer.verify();
    }

    @Test
    void 아티스트_최근_앨범은_한_번에_10명까지만_묶는다() {
        List<Long> eleven = LongStream.rangeClosed(1, 11).boxed().toList();

        assertThatThrownBy(() -> itunesClient.lookupRecentAlbums(eleven, "KR"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void YouTube_영상을_찾으면_캐시해서_한_번만_요청한다() {
        youtubeServer.expect(once(), requestTo(containsString("/search")))
                .andRespond(withSuccess(YOUTUBE_RESULT, MediaType.APPLICATION_JSON));

        String first = youtubeService.searchVideoId("Oasis Wonderwall");
        String second = youtubeService.searchVideoId(" oasis wonderwall ");

        assertThat(first).isEqualTo("abc123");
        assertThat(second).isEqualTo("abc123");
        youtubeServer.verify();
    }

    @Test
    void YouTube_검색_결과가_없으면_캐시하지_않는다() {
        youtubeServer.expect(once(), method(HttpMethod.GET))
                .andRespond(withSuccess("{\"items\":[]}", MediaType.APPLICATION_JSON));
        youtubeServer.expect(once(), method(HttpMethod.GET))
                .andRespond(withSuccess(YOUTUBE_RESULT, MediaType.APPLICATION_JSON));

        assertThat(youtubeService.searchVideoId("unknown")).isNull();
        assertThat(youtubeService.searchVideoId("unknown")).isEqualTo("abc123");
        youtubeServer.verify();
    }

    @Test
    void YouTube_할당량_초과는_503이고_오류_메시지에_API_키가_없다() {
        youtubeServer.expect(once(), method(HttpMethod.GET)).andRespond(withStatus(HttpStatus.FORBIDDEN));

        assertThatThrownBy(() -> youtubeService.searchVideoId("quota"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.EXTERNAL_API_UNAVAILABLE)
                .satisfies(exception -> assertThat(exception.getMessage()).doesNotContain(API_KEY));
    }

    @Test
    void YouTube_API_키가_없으면_외부_호출_없이_결과가_없다() {
        YoutubeService withoutKey = new YoutubeService(RestClient.builder(), "");

        assertThat(withoutKey.searchVideoId("anything")).isNull();
    }

    private static final String ALBUM_RESULT = """
            {"resultCount":3,"results":[
              {"wrapperType":"collection","collectionType":"Album","collectionId":50,"artistId":7,
               "artistName":"Artist","collectionName":"Album","trackCount":2,
               "collectionViewUrl":"https://music.apple.com/kr/album/album/50"},
              {"wrapperType":"track","kind":"song","trackId":501,"collectionId":50,"trackName":"One",
               "trackNumber":1,"discNumber":1,"trackTimeMillis":200000},
              {"wrapperType":"track","kind":"song","trackId":502,"collectionId":50,"trackName":"Two",
               "trackNumber":2,"discNumber":1}
            ]}
            """;

    @Test
    void 앨범_조회는_앨범_정보와_수록곡을_한_번에_읽고_캐시한다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("id", "50"))
                .andExpect(queryParam("entity", "song"))
                .andRespond(withSuccess(ALBUM_RESULT, MediaType.APPLICATION_JSON));

        ItunesAlbumLookup first = itunesClient.lookupAlbum(50L).orElseThrow();
        ItunesAlbumLookup second = itunesClient.lookupAlbum(50L).orElseThrow();

        assertThat(first.album().getCollectionName()).isEqualTo("Album");
        assertThat(first.album().getCollectionViewUrl()).isEqualTo("https://music.apple.com/kr/album/album/50");
        assertThat(first.tracks()).extracting(ItunesResultDto::getTrackId).containsExactly(501L, 502L);
        assertThat(first.tracks().get(0).getTrackNumber()).isEqualTo(1);
        assertThat(second).isSameAs(first);
        itunesServer.verify();
    }

    @Test
    void 앨범_조회는_기본_스토어에_없으면_KR_스토어로_보완_조회한다() {
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("country"))
                .andRespond(withSuccess("{\"resultCount\":0,\"results\":[]}", MediaType.APPLICATION_JSON));
        itunesServer.expect(once(), requestTo(containsString("/lookup")))
                .andExpect(queryParam("country", "KR"))
                .andRespond(withSuccess(ALBUM_RESULT, MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookupAlbum(50L)).isPresent();
        itunesServer.verify();
    }

    @Test
    void 두_스토어_모두_없는_앨범은_비어_있고_캐시하지_않는다() {
        itunesServer.expect(times(4), method(HttpMethod.GET))
                .andRespond(withSuccess("{\"resultCount\":0,\"results\":[]}", MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookupAlbum(51L)).isEmpty();
        assertThat(itunesClient.lookupAlbum(51L)).isEmpty();
        itunesServer.verify();
    }
}
