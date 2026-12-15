package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.config.ConcertSyncProperties;
import io.github.haengguk.wavespace.dto.ConcertArtistRefDto;
import io.github.haengguk.wavespace.dto.ConcertDetailResponseDto;
import io.github.haengguk.wavespace.dto.ConcertPageResponseDto;
import io.github.haengguk.wavespace.dto.ConcertSummaryResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertArtist;
import io.github.haengguk.wavespace.models.ConcertStatus;
import io.github.haengguk.wavespace.models.ConcertVenue;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
@Transactional(readOnly = true)
public class ConcertQueryService {

    public static final Pattern KOPIS_ID = Pattern.compile("^PF\\d{1,14}$");
    public static final String ATTRIBUTION = "출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)";
    public static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 50;
    static final int MAX_QUERY_LENGTH = 50;
    // 아티스트 한 명의 공연 목록 상한. 오픈런·투어가 겹쳐도 화면 한 번에 충분한 수
    static final int MAX_ARTIST_CONCERTS = 50;

    // 세트리스트 조회에 필요한 공연 정보. 아티스트는 MBID가 있는 확정 연결만
    public record SetlistTarget(LocalDate startDate, LocalDate endDate, String area, List<LinkedArtist> artists) {
    }

    public record LinkedArtist(ConcertArtistRefDto ref, String musicbrainzId) {
    }

    private final ConcertRepository concertRepository;
    private final ConcertArtistRepository concertArtistRepository;
    private final ArtistRepository artistRepository;
    private final SongRepository songRepository;
    private final ConcertSyncProperties properties;
    private final Clock clock;

    public ConcertQueryService(ConcertRepository concertRepository, ConcertArtistRepository concertArtistRepository,
            ArtistRepository artistRepository, SongRepository songRepository, ConcertSyncProperties properties,
            Clock clock) {
        this.concertRepository = concertRepository;
        this.concertArtistRepository = concertArtistRepository;
        this.artistRepository = artistRepository;
        this.songRepository = songRepository;
        this.properties = properties;
        this.clock = clock;
    }

    // from·to는 공연 기간이 그 구간과 겹치는지로 거름. 지난 공연은 적재 범위(기본 90일) 안만.
    // foreignTour면 내한 공연만
    public ConcertPageResponseDto getConcerts(ConcertStatus status, String area, LocalDate from, LocalDate to,
            String query, boolean foreignTour, int page, int size) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "기간의 시작일이 종료일보다 늦습니다.");
        }
        String keyword = query == null || query.isBlank() ? null : query.strip();
        if (keyword != null && keyword.length() > MAX_QUERY_LENGTH) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "검색어는 " + MAX_QUERY_LENGTH + "자까지 입력할 수 있습니다.");
        }
        LocalDate today = LocalDate.now(clock);
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), pageSize, sortOf(status));
        Page<Concert> concerts = concertRepository.findAll(
                filter(status, blankToNull(area), from, to, keyword, foreignTour, today), pageable);
        List<ConcertSummaryResponseDto> items = summaries(concerts.getContent(), today);
        return new ConcertPageResponseDto(items, concerts.getNumber(), concerts.getSize(),
                concerts.getTotalElements(), concerts.getTotalPages());
    }

    public ConcertDetailResponseDto getConcert(String kopisId) {
        Concert concert = findVisible(kopisId);
        ConcertVenue venue = concert.getVenue();
        ConcertDetailResponseDto.Venue venueDto = new ConcertDetailResponseDto.Venue(
                concert.getVenueName(),
                venue == null ? null : venue.getAddress(),
                venue == null ? null : venue.getLatitude(),
                venue == null ? null : venue.getLongitude(),
                venue == null ? null : venue.getHomepageUrl());
        List<ConcertDetailResponseDto.TicketLink> ticketLinks = concert.getTicketLinks().stream()
                .map(link -> new ConcertDetailResponseDto.TicketLink(link.name(), link.url()))
                .toList();
        return new ConcertDetailResponseDto(
                concert.getKopisId(),
                concert.getTitle(),
                concert.getGenreName(),
                concert.getStartDate(),
                concert.getEndDate(),
                ConcertStatus.of(concert.getStartDate(), concert.getEndDate(), LocalDate.now(clock)),
                concert.isOpenRun(),
                concert.isForeignTour(),
                concert.isFestival(),
                concert.getPosterUrl(),
                concert.getArea(),
                venueDto,
                concert.getCastText(),
                concert.getCrewText(),
                concert.getRuntime(),
                concert.getAgeLimit(),
                concert.getPriceText(),
                concert.getScheduleText(),
                concert.getProducerText(),
                ticketLinks,
                artistsByConcert(List.of(concert.getId())).getOrDefault(concert.getId(), List.of()),
                concert.getKopisUpdatedAt(),
                concert.getDetailFetchedAt(),
                ATTRIBUTION);
    }

    // 아티스트 경로 규칙은 프로필과 같음. status가 없으면 공연 중·예정 공연을 시작일 순으로
    public List<ConcertSummaryResponseDto> getArtistConcerts(String artistName, Long itunesArtistId,
            ConcertStatus status) {
        Optional<Artist> artist = findArtist(artistName, itunesArtistId);
        if (artist.isEmpty()) {
            return List.of();
        }
        LocalDate today = LocalDate.now(clock);
        Comparator<Concert> order = status == ConcertStatus.PAST
                ? Comparator.comparing(Concert::getEndDate).reversed().thenComparing(Concert::getId)
                : Comparator.comparing(Concert::getStartDate).thenComparing(Concert::getId);
        List<Concert> concerts = concertArtistRepository
                .findConfirmedOfArtist(artist.get().getId(), today.minusDays(properties.pastDays()))
                .stream()
                .map(ConcertArtist::getConcert)
                .filter(concert -> matches(concert, status, today))
                .sorted(order)
                .limit(MAX_ARTIST_CONCERTS)
                .toList();
        return summaries(concerts, today);
    }

    public SetlistTarget getSetlistTarget(String kopisId) {
        Concert concert = findVisible(kopisId);
        List<LinkedArtist> artists = concertArtistRepository.findConfirmedByConcertIds(List.of(concert.getId()))
                .stream()
                .map(ConcertArtist::getArtist)
                .filter(artist -> artist.getMusicbrainzId() != null)
                .map(artist -> new LinkedArtist(new ConcertArtistRefDto(artist.getItunesArtistId(), artist.getName()),
                        artist.getMusicbrainzId()))
                .toList();
        return new SetlistTarget(concert.getStartDate(), concert.getEndDate(), concert.getArea(), artists);
    }

    public static void validateKopisId(String kopisId) {
        if (kopisId == null || !KOPIS_ID.matcher(kopisId).matches()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "공연 ID 형식이 올바르지 않습니다.");
        }
    }

    // 권리자 요청으로 내렸거나(REMOVED) KOPIS에서 사라진(UNAVAILABLE) 공연은 없는 공연으로 취급
    private Concert findVisible(String kopisId) {
        validateKopisId(kopisId);
        return concertRepository.findByKopisId(kopisId)
                .filter(concert -> concert.getCatalogStatus() == CatalogStatus.ACTIVE)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "공연을 찾을 수 없습니다."));
    }

    private Optional<Artist> findArtist(String artistName, Long itunesArtistId) {
        Long artistId = itunesArtistId != null ? itunesArtistId : songRepository
                .findArtistIdsByExactName(artistName, PageRequest.of(0, 1)).stream().findFirst().orElse(null);
        return artistId == null ? Optional.empty() : artistRepository.findByItunesArtistId(artistId);
    }

    private boolean matches(Concert concert, ConcertStatus status, LocalDate today) {
        ConcertStatus actual = ConcertStatus.of(concert.getStartDate(), concert.getEndDate(), today);
        return status == null ? actual != ConcertStatus.PAST : actual == status;
    }

    private Specification<Concert> filter(ConcertStatus status, String area, LocalDate from, LocalDate to,
            String keyword, boolean foreignTour, LocalDate today) {
        return (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(builder.equal(root.get("catalogStatus"), CatalogStatus.ACTIVE));
            switch (status) {
                case UPCOMING -> predicates.add(builder.greaterThan(root.<LocalDate>get("startDate"), today));
                case ONGOING -> {
                    predicates.add(builder.lessThanOrEqualTo(root.<LocalDate>get("startDate"), today));
                    predicates.add(builder.greaterThanOrEqualTo(root.<LocalDate>get("endDate"), today));
                }
                case PAST -> {
                    predicates.add(builder.lessThan(root.<LocalDate>get("endDate"), today));
                    predicates.add(builder.greaterThanOrEqualTo(root.<LocalDate>get("endDate"),
                            today.minusDays(properties.pastDays())));
                }
            }
            if (area != null) {
                predicates.add(builder.equal(root.<String>get("area"), area));
            }
            if (from != null) {
                predicates.add(builder.greaterThanOrEqualTo(root.<LocalDate>get("endDate"), from));
            }
            if (to != null) {
                predicates.add(builder.lessThanOrEqualTo(root.<LocalDate>get("startDate"), to));
            }
            if (keyword != null) {
                String pattern = "%" + escapeLike(keyword.toLowerCase(Locale.ROOT)) + "%";
                predicates.add(builder.or(
                        builder.like(builder.lower(root.<String>get("title")), pattern, '\\'),
                        builder.like(builder.lower(root.<String>get("castText")), pattern, '\\')));
            }
            if (foreignTour) {
                List<Predicate> anyOf = new ArrayList<>();
                anyOf.add(builder.isTrue(root.<Boolean>get("foreignTour")));
                Concert.FOREIGN_TOUR_TITLE_WORDS.forEach(
                        word -> anyOf.add(builder.like(root.<String>get("title"), "%" + word + "%")));
                predicates.add(builder.or(anyOf.toArray(Predicate[]::new)));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }

    // 예정은 가까운 순, 공연 중은 끝나는 순, 지난 공연은 최근 순
    private static Sort sortOf(ConcertStatus status) {
        return switch (status) {
            case UPCOMING -> Sort.by(Sort.Order.asc("startDate"), Sort.Order.asc("id"));
            case ONGOING -> Sort.by(Sort.Order.asc("endDate"), Sort.Order.asc("id"));
            case PAST -> Sort.by(Sort.Order.desc("endDate"), Sort.Order.desc("id"));
        };
    }

    private List<ConcertSummaryResponseDto> summaries(List<Concert> concerts, LocalDate today) {
        Map<Long, List<ConcertArtistRefDto>> artists = artistsByConcert(concerts.stream().map(Concert::getId).toList());
        return concerts.stream()
                .map(concert -> new ConcertSummaryResponseDto(
                        concert.getKopisId(),
                        concert.getTitle(),
                        concert.getStartDate(),
                        concert.getEndDate(),
                        ConcertStatus.of(concert.getStartDate(), concert.getEndDate(), today),
                        concert.getVenueName(),
                        concert.getArea(),
                        concert.getPosterUrl(),
                        concert.isOpenRun(),
                        concert.isForeignTour(),
                        concert.isFestival(),
                        artists.getOrDefault(concert.getId(), List.of())))
                .toList();
    }

    private Map<Long, List<ConcertArtistRefDto>> artistsByConcert(Collection<Long> concertIds) {
        Map<Long, List<ConcertArtistRefDto>> artists = new HashMap<>();
        if (concertIds.isEmpty()) {
            return artists;
        }
        for (ConcertArtist link : concertArtistRepository.findConfirmedByConcertIds(concertIds)) {
            Artist artist = link.getArtist();
            artists.computeIfAbsent(link.getConcert().getId(), key -> new ArrayList<>())
                    .add(new ConcertArtistRefDto(artist.getItunesArtistId(), artist.getName()));
        }
        return artists;
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
