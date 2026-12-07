package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.OgPreviewResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.setlist.SetlistFetcher;
import io.github.haengguk.wavespace.services.setlist.SetlistFmClient;
import io.github.haengguk.wavespace.services.setlist.SetlistFmResponse;
import io.github.haengguk.wavespace.services.setlist.SetlistService;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

import static io.github.haengguk.wavespace.services.OgText.join;

// 세트리스트만 DB에 없어 setlist.fm 캐시 조회를 씀. 외부 호출 동안 DB 연결을 잡지 않도록 트랜잭션 없음.
// 호출 예산·정지 구간·장애도 모두 404로 돌려 에지 함수가 원본 페이지를 그대로 내보내게 함
@Service
public class OgSetlistPreviewLoader {

    static final String SOURCE_CREDIT = "출처 setlist.fm";
    private static final String NOT_FOUND_MESSAGE = "미리보기 대상을 찾을 수 없습니다.";
    private static final DateTimeFormatter EVENT_DATE = DateTimeFormatter.ofPattern("dd-MM-yyyy");

    private final SetlistFmClient client;
    private final SetlistFetcher fetcher;
    private final ArtistRepository artistRepository;

    public OgSetlistPreviewLoader(SetlistFmClient client, SetlistFetcher fetcher,
            ArtistRepository artistRepository) {
        this.client = client;
        this.fetcher = fetcher;
        this.artistRepository = artistRepository;
    }

    // OgPreviewLoader와 같은 캐시·키 형식. 예외(404)는 캐시에 남지 않음
    @Cacheable(cacheNames = CacheConfig.OG_PREVIEW, key = "'setlists:' + #setlistId")
    public OgPreviewResponseDto load(String setlistId) {
        if (!SetlistService.SETLIST_ID.matcher(setlistId).matches() || !client.configured()) {
            throw notFound();
        }
        SetlistFmResponse.Setlist setlist;
        try {
            setlist = fetcher.setlist(setlistId).orElseThrow(OgSetlistPreviewLoader::notFound);
        } catch (BusinessException e) {
            throw notFound();
        }

        SetlistFmResponse.Artist performer = setlist.artist();
        String artistName = performer == null ? "" : OgText.clean(performer.name());
        LocalDate eventDate = eventDate(setlist.eventDate());
        String title = join(artistName.isEmpty() ? "세트리스트" : artistName + " 세트리스트",
                eventDate == null ? "" : OgText.date(eventDate));

        int songCount = setlist.songCount();
        Artist photo = photoArtist(performer == null ? null : performer.mbid());
        String description = join(place(setlist.venue()), songCount == 0 ? "" : "곡 " + songCount + "개",
                SOURCE_CREDIT, photo == null ? "" : OgText.photoCredit(photo));
        return new OgPreviewResponseDto(title, description, photo == null ? null : OgText.photoUrl(photo),
                "/setlists/" + setlistId);
    }

    // 공연장·도시는 setlist.fm 원문 그대로
    private static String place(SetlistFmResponse.Venue venue) {
        if (venue == null) {
            return "";
        }
        List<String> parts = new ArrayList<>();
        String name = OgText.clean(venue.name());
        if (!name.isEmpty()) {
            parts.add(name);
        }
        String city = venue.city() == null ? "" : OgText.clean(venue.city().name());
        if (!city.isEmpty()) {
            parts.add(city);
        }
        return String.join(", ", parts);
    }

    // MBID로 연결된 우리 아티스트 중 쓸 수 있는 사진이 있는 첫 번째
    private Artist photoArtist(String mbid) {
        if (mbid == null || mbid.isBlank()) {
            return null;
        }
        return artistRepository.findByMusicbrainzId(mbid).stream()
                .filter(OgText::hasPhoto)
                .findFirst()
                .orElse(null);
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
        return new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE);
    }
}
