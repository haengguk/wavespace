package io.github.haengguk.wavespace.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.cache.support.SimpleCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.List;

@Configuration
@EnableCaching
public class CacheConfig {

    public static final String ITUNES_SEARCH = "itunesSearch";
    public static final String ITUNES_ALBUMS = "itunesAlbums";
    public static final String ITUNES_ARTISTS = "itunesArtists";
    public static final String ITUNES_ARTIST_ALBUMS = "itunesArtistAlbums";
    public static final String ITUNES_ARTIST_SONGS = "itunesArtistSongs";
    public static final String ITUNES_ALBUM = "itunesAlbum";
    public static final String ITUNES_PREVIEW = "itunesPreview";
    public static final String YOUTUBE_VIDEO = "youtubeVideo";
    public static final String RANKINGS = "rankings";
    public static final String NEW_RELEASES = "newReleases";
    public static final String OG_PREVIEW = "ogPreview";
    public static final String SETLISTS_BY_ARTIST = "setlistsByArtist";
    public static final String SETLIST = "setlist";
    public static final String SETLIST_SEARCH = "setlistSearch";
    public static final String ADMIN_STATS = "adminStats";

    @Bean
    public CacheManager cacheManager() {
        SimpleCacheManager cacheManager = new SimpleCacheManager();
        cacheManager.setCaches(List.of(
                // iTunes 호출 한도(분당 약 20회)를 모든 방문자가 나눠 쓰므로 이름 검색은 iTunes 응답의 max-age와 같은 하루 보관.
                // 곡 검색은 한 항목이 최대 50곡이라 1,000개면 60MB 안팎
                cache(ITUNES_SEARCH, Duration.ofHours(24), 1_000),
                cache(ITUNES_ALBUMS, Duration.ofHours(24), 1_000),
                cache(ITUNES_ARTISTS, Duration.ofHours(24), 2_000),
                cache(ITUNES_ARTIST_ALBUMS, Duration.ofMinutes(30), 500),
                // 한 항목이 최대 100곡이라 다른 캐시보다 항목 수를 작게
                cache(ITUNES_ARTIST_SONGS, Duration.ofMinutes(30), 200),
                cache(ITUNES_ALBUM, Duration.ofMinutes(30), 500),
                // 리뷰 카드 미리듣기 대표 곡. 같은 카드를 여러 사람이 눌러도 iTunes는 30분에 한 번
                cache(ITUNES_PREVIEW, Duration.ofMinutes(30), 2_000),
                // 검색 1회가 할당량 100유닛이라 오래 보관한다.
                cache(YOUTUBE_VIDEO, Duration.ofHours(24), 5_000),
                // 리뷰 변경은 최대 10분 늦게 반영. 조건 조합마다 전체 집계가 필요해 항목 수를 넉넉히 둠.
                cache(RANKINGS, Duration.ofMinutes(10), 1_000),
                // 신보 목록도 순위처럼 최대 10분 늦게 반영. 키는 정렬·종류·장르 조합뿐
                cache(NEW_RELEASES, Duration.ofMinutes(10), 100),
                // 링크 미리보기 문구는 변경이 최대 10분 늦게 반영. 공개 경로라 항목 수에 상한.
                cache(OG_PREVIEW, Duration.ofMinutes(10), 5_000),
                // setlist.fm 약관상 짧은 캐시만 허용. 호출 예산을 아끼되 수정된 세트리스트는 하루 안에 반영
                cache(SETLISTS_BY_ARTIST, Duration.ofHours(6), 2_000),
                cache(SETLIST, Duration.ofHours(6), 2_000),
                cache(SETLIST_SEARCH, Duration.ofHours(6), 2_000),
                // 관리자 통계는 원본을 바로 집계. 하루 몇 번 보는 화면이라 5분 늦게 반영해도 충분하고 키는 API·기간 조합뿐
                cache(ADMIN_STATS, Duration.ofMinutes(5), 32)));
        return cacheManager;
    }

    private CaffeineCache cache(String name, Duration expireAfterWrite, long maximumSize) {
        return new CaffeineCache(name, Caffeine.newBuilder()
                .expireAfterWrite(expireAfterWrite)
                .maximumSize(maximumSize)
                .build());
    }
}
