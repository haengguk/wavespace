package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.dto.ArtistSetlistsResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSongResponseDto;
import io.github.haengguk.wavespace.dto.ConcertSetlistsResponseDto;
import io.github.haengguk.wavespace.dto.SetlistDetailResponseDto;
import io.github.haengguk.wavespace.dto.SetlistSummaryResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.services.ArtistSongService;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService.LinkedArtist;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService.SetlistTarget;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

// 공개 GET이라 남이 호출 예산을 소진하지 않도록 횟수 제한은 캐시 앞에서 확인.
// 외부 호출 동안 DB 연결을 잡지 않도록 트랜잭션 없이 조회
@Service
public class SetlistService {

    private static final Logger log = LoggerFactory.getLogger(SetlistService.class);
    public static final Pattern SETLIST_ID = Pattern.compile("^[0-9a-f]{6,12}$");
    static final int MAX_PAGE = 100;
    // 페스티벌처럼 연결 아티스트가 많아도 한 요청의 외부 호출 수를 제한
    static final int MAX_CONCERT_ARTISTS = 3;
    // 같은 MBID에 iTunes 아티스트가 여럿 연결돼도 곡 목록 조회 수를 제한
    static final int MAX_SONG_ARTISTS = 2;
    static final String KOREA = "KR";
    // KOPIS 지역 값. 국외 공연은 국가 조건 없이 검색
    static final String ABROAD_AREA = "해외";
    private static final DateTimeFormatter EVENT_DATE = DateTimeFormatter.ofPattern("dd-MM-yyyy");
    // 곡 연결용. iTunes 제목 끝의 "(feat. …)", "[Live]" 같은 꼬리
    private static final Pattern TRAILING_VERSION = Pattern.compile("\\s*[(\\[][^()\\[\\]]*[)\\]]\\s*$");

    private final SetlistFmClient client;
    private final SetlistFetcher fetcher;
    private final RateLimiter rateLimiter;
    private final ArtistRepository artistRepository;
    private final SongRepository songRepository;
    private final ArtistSongService artistSongService;
    private final ConcertQueryService concertQueryService;
    private final Clock clock;

    public SetlistService(SetlistFmClient client, SetlistFetcher fetcher, RateLimiter rateLimiter,
            ArtistRepository artistRepository, SongRepository songRepository, ArtistSongService artistSongService,
            ConcertQueryService concertQueryService, Clock clock) {
        this.client = client;
        this.fetcher = fetcher;
        this.rateLimiter = rateLimiter;
        this.artistRepository = artistRepository;
        this.songRepository = songRepository;
        this.artistSongService = artistSongService;
        this.concertQueryService = concertQueryService;
        this.clock = clock;
    }

    // 아티스트 경로 규칙은 프로필과 같음. iTunes 아티스트 ID가 없으면 정확히 같은 이름의 곡으로 찾음
    public ArtistSetlistsResponseDto getArtistSetlists(String artistName, Long itunesArtistId, int page,
            String clientIp) {
        if (page < 1 || page > MAX_PAGE) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "페이지 번호가 올바르지 않습니다.");
        }
        if (!client.configured()) {
            return ArtistSetlistsResponseDto.disabled();
        }
        rateLimiter.consume(RateLimitRule.SETLIST_IP, clientIp);
        Long artistId = itunesArtistId != null ? itunesArtistId : songRepository
                .findArtistIdsByExactName(artistName, PageRequest.of(0, 1)).stream().findFirst().orElse(null);
        String mbid = artistId == null ? null : artistRepository.findByItunesArtistId(artistId)
                .map(Artist::getMusicbrainzId).orElse(null);
        // 이름으로 setlist.fm을 검색하지 않음. 동명이인의 공연이 붙는 것보다 비워 두는 편이 나음
        if (mbid == null) {
            return ArtistSetlistsResponseDto.unlinked(page);
        }
        SetlistFmResponse.Page result = fetcher.artistSetlists(mbid, page);
        List<SetlistSummaryResponseDto> setlists = result.setlist().stream().map(SetlistService::summary).toList();
        int totalPages = result.itemsPerPage() <= 0 ? 0
                : (result.total() + result.itemsPerPage() - 1) / result.itemsPerPage();
        String artistUrl = result.setlist().stream()
                .map(SetlistFmResponse.Setlist::artist)
                .filter(artist -> artist != null && artist.url() != null)
                .map(SetlistFmResponse.Artist::url)
                .findFirst().orElse(null);
        return new ArtistSetlistsResponseDto(true, true, page, totalPages, result.total(), artistUrl, setlists);
    }

    public SetlistDetailResponseDto getSetlist(String setlistId, String clientIp) {
        if (setlistId == null || !SETLIST_ID.matcher(setlistId).matches()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "세트리스트 ID 형식이 올바르지 않습니다.");
        }
        if (!client.configured()) {
            throw notFound();
        }
        rateLimiter.consume(RateLimitRule.SETLIST_IP, clientIp);
        SetlistFmResponse.Setlist setlist = fetcher.setlist(setlistId).orElseThrow(SetlistService::notFound);
        SetlistFmResponse.Artist artist = setlist.artist();
        List<Long> itunesArtistIds = itunesArtistIds(artist);
        Map<String, MatchedSong> songsByTitle = songsByTitle(setlist, itunesArtistIds);
        List<SetlistDetailResponseDto.SetDto> sets = setlist.songSets().stream()
                .map(set -> new SetlistDetailResponseDto.SetDto(set.name(), set.encore(), set.songs().stream()
                        .map(song -> song(song, songsByTitle))
                        .toList()))
                .toList();
        SetlistFmResponse.City city = setlist.venue() == null ? null : setlist.venue().city();
        SetlistFmResponse.Country country = city == null ? null : city.country();
        return new SetlistDetailResponseDto(
                setlist.id(),
                eventDate(setlist.eventDate()),
                artist == null ? null : new SetlistDetailResponseDto.ArtistRef(artist.mbid(), artist.name(),
                        artist.url(), itunesArtistIds.stream().findFirst().orElse(null)),
                setlist.venue() == null ? null : setlist.venue().name(),
                city == null ? null : city.name(),
                country == null ? null : country.code(),
                country == null ? null : country.name(),
                setlist.tour() == null ? null : setlist.tour().name(),
                setlist.info(),
                sets,
                setlist.url());
    }

    // KOPIS와 setlist.fm은 공연장 이름 언어가 달라 같은 아티스트·같은 날짜로만 맞춤.
    // 하루 공연은 날짜로 정확히, 여러 날 공연은 연도로 찾은 뒤 기간 안의 것만(연도당 첫 20건)
    public ConcertSetlistsResponseDto getConcertSetlists(String kopisId, String clientIp) {
        ConcertQueryService.validateKopisId(kopisId);
        if (!client.configured()) {
            return ConcertSetlistsResponseDto.disabled();
        }
        rateLimiter.consume(RateLimitRule.SETLIST_IP, clientIp);
        SetlistTarget target = concertQueryService.getSetlistTarget(kopisId);
        LocalDate today = LocalDate.now(clock);
        if (target.startDate().isAfter(today) || target.artists().isEmpty()) {
            return new ConcertSetlistsResponseDto(true, List.of());
        }
        LocalDate lastDay = target.endDate().isAfter(today) ? today : target.endDate();
        String countryCode = ABROAD_AREA.equals(target.area()) ? null : KOREA;
        List<ConcertSetlistsResponseDto.Item> items = new ArrayList<>();
        for (LinkedArtist artist : target.artists().stream().limit(MAX_CONCERT_ARTISTS).toList()) {
            for (SetlistFmResponse.Page page : searchPages(artist.musicbrainzId(), countryCode, target.startDate(),
                    lastDay)) {
                for (SetlistFmResponse.Setlist setlist : page.setlist()) {
                    LocalDate eventDate = eventDate(setlist.eventDate());
                    if (eventDate != null && !eventDate.isBefore(target.startDate()) && !eventDate.isAfter(lastDay)) {
                        items.add(new ConcertSetlistsResponseDto.Item(artist.ref(),
                                setlist.artist() == null ? null : setlist.artist().url(), summary(setlist)));
                    }
                }
            }
        }
        items.sort((left, right) -> right.setlist().eventDate().compareTo(left.setlist().eventDate()));
        return new ConcertSetlistsResponseDto(true, items);
    }

    // 오픈런처럼 기간이 긴 공연은 최근 두 해만
    private List<SetlistFmResponse.Page> searchPages(String mbid, String countryCode, LocalDate startDate,
            LocalDate lastDay) {
        if (startDate.equals(lastDay)) {
            return List.of(fetcher.searchSetlists(mbid, countryCode, null, startDate));
        }
        List<SetlistFmResponse.Page> pages = new ArrayList<>();
        int firstYear = Math.max(startDate.getYear(), lastDay.getYear() - 1);
        for (int year = lastDay.getYear(); year >= firstYear; year--) {
            pages.add(fetcher.searchSetlists(mbid, countryCode, year, null));
        }
        return pages;
    }

    private static SetlistSummaryResponseDto summary(SetlistFmResponse.Setlist setlist) {
        SetlistFmResponse.City city = setlist.venue() == null ? null : setlist.venue().city();
        return new SetlistSummaryResponseDto(
                setlist.id(),
                eventDate(setlist.eventDate()),
                setlist.venue() == null ? null : setlist.venue().name(),
                city == null ? null : city.name(),
                city == null || city.country() == null ? null : city.country().code(),
                setlist.tour() == null ? null : setlist.tour().name(),
                setlist.songCount(),
                setlist.url());
    }

    private static SetlistDetailResponseDto.SongDto song(SetlistFmResponse.Song song,
            Map<String, MatchedSong> songsByTitle) {
        MatchedSong matched = isOwnSong(song)
                ? songsByTitle.getOrDefault(ArtistNames.normalize(song.name()), MatchedSong.NONE)
                : MatchedSong.NONE;
        return new SetlistDetailResponseDto.SongDto(
                song.name(),
                song.info(),
                Boolean.TRUE.equals(song.tape()),
                song.cover() == null ? null : song.cover().name(),
                song.guest() == null ? null : song.guest().name(),
                matched.itunesTrackId(),
                matched.imageUrl(),
                matched.previewUrl(),
                matched.averageRating(),
                matched.reviewCount());
    }

    // 녹음 재생과 커버곡은 이 아티스트의 곡이 아니라 연결하지 않음
    private static boolean isOwnSong(SetlistFmResponse.Song song) {
        return song.name() != null && !Boolean.TRUE.equals(song.tape()) && song.cover() == null;
    }

    private List<Long> itunesArtistIds(SetlistFmResponse.Artist artist) {
        if (artist == null || artist.mbid() == null) {
            return List.of();
        }
        return artistRepository.findByMusicbrainzId(artist.mbid()).stream()
                .map(Artist::getItunesArtistId)
                .limit(MAX_SONG_ARTISTS)
                .toList();
    }

    // 저장된 곡은 누군가 평가했거나 차트에 오른 곡뿐이라, 나머지는 아티스트의 iTunes 곡 목록에서 찾음.
    // 제목이 정확히 같은 곡이 먼저, 그중에서는 저장된 곡이 먼저. 꼬리를 뗀 제목은 그 뒤
    private Map<String, MatchedSong> songsByTitle(SetlistFmResponse.Setlist setlist, List<Long> artistIds) {
        boolean hasOwnSong = setlist.songSets().stream()
                .flatMap(set -> set.songs().stream())
                .anyMatch(SetlistService::isOwnSong);
        if (artistIds.isEmpty() || !hasOwnSong) {
            return Map.of();
        }
        List<ArtistSongResponseDto> listed = listedSongs(artistIds);
        Map<Long, String> previewUrls = new HashMap<>();
        listed.stream()
                .filter(song -> song.previewUrl() != null)
                .forEach(song -> previewUrls.putIfAbsent(song.itunesTrackId(), song.previewUrl()));

        List<MatchedSong> songs = new ArrayList<>();
        // 같은 제목이 여러 곡(싱글·앨범 수록)이면 리뷰가 많은 곡으로
        songRepository.findByItunesArtistIdInAndCatalogStatus(artistIds, CatalogStatus.ACTIVE).stream()
                .sorted(Comparator.comparingInt(Song::getReviewCount).reversed().thenComparing(Song::getId))
                .forEach(song -> songs.add(MatchedSong.of(song, previewUrls.get(song.getItunesTrackId()))));
        listed.forEach(song -> songs.add(MatchedSong.of(song)));

        Map<String, MatchedSong> byTitle = new HashMap<>();
        songs.forEach(song -> putTitle(byTitle, song.title(), song));
        songs.forEach(song -> putTitle(byTitle, withoutVersion(song.title()), song));
        return byTitle;
    }

    // iTunes 응답은 캐시됨. 실패해도 저장된 곡으로 이어지므로 세트리스트는 그대로 보임
    private List<ArtistSongResponseDto> listedSongs(List<Long> artistIds) {
        List<ArtistSongResponseDto> songs = new ArrayList<>();
        for (Long artistId : artistIds) {
            try {
                songs.addAll(artistSongService.getAllSongs(artistId));
            } catch (BusinessException e) {
                log.warn("세트리스트 곡 연결용 iTunes 곡 목록 조회 실패(아티스트 {}): {}", artistId, e.getMessage());
            }
        }
        return songs;
    }

    private record MatchedSong(String title, Long itunesTrackId, String imageUrl, String previewUrl,
            double averageRating, int reviewCount) {

        private static final MatchedSong NONE = new MatchedSong(null, null, null, null, 0.0, 0);

        private static MatchedSong of(Song song, String previewUrl) {
            return new MatchedSong(song.getTitle(), song.getItunesTrackId(), song.visibleImageUrl(), previewUrl,
                    song.getAverageRating(), song.getReviewCount());
        }

        private static MatchedSong of(ArtistSongResponseDto song) {
            return new MatchedSong(song.title(), song.itunesTrackId(), song.imageUrl(), song.previewUrl(),
                    song.averageRating(), song.reviewCount());
        }
    }

    private static String withoutVersion(String title) {
        if (title == null) {
            return null;
        }
        String stripped = title;
        String previous;
        do {
            previous = stripped;
            stripped = TRAILING_VERSION.matcher(previous).replaceFirst("");
        } while (!stripped.equals(previous));
        return stripped;
    }

    private static void putTitle(Map<String, MatchedSong> byTitle, String title, MatchedSong song) {
        String key = ArtistNames.normalize(title);
        if (!key.isEmpty() && song.itunesTrackId() != null) {
            byTitle.putIfAbsent(key, song);
        }
    }

    private static LocalDate eventDate(String value) {
        if (value == null) {
            return null;
        }
        try {
            return LocalDate.parse(value, EVENT_DATE);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "세트리스트를 찾을 수 없습니다.");
    }
}
