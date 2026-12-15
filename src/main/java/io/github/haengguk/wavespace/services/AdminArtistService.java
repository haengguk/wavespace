package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto;
import io.github.haengguk.wavespace.dto.AdminArtistDetailResponseDto;
import io.github.haengguk.wavespace.dto.AdminArtistPageResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistMediaSource;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.catalog.ImageLicensePolicy;
import io.github.haengguk.wavespace.services.catalog.ThrottledCaller;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClientException;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

// 관리자가 위키미디어 공용 파일을 아티스트 사진·배경으로 직접 지정. 지정한 값은 자동 수집이 덮어쓰지 않음.
// 파일 확인(외부 호출)은 트랜잭션 밖에서 하고, 저장과 감사 기록만 한 트랜잭션으로 묶음
@Service
public class AdminArtistService {

    public enum MediaKind {
        PHOTO,
        BANNER
    }

    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> PHOTO_MIMES = Set.of("image/jpeg", "image/png");
    private static final int MIN_PHOTO_SIDE = 300;
    private static final int MIN_BANNER_WIDTH = 1000;
    private static final int MAX_FILE_NAME_LENGTH = 255;

    private final AdminGuard adminGuard;
    private final ArtistRepository artistRepository;
    private final WikimediaClient wikimediaClient;
    private final ThrottledCaller wikimediaCaller;
    private final WikimediaProperties wikimediaProperties;
    private final ArtistMediaResolver artistMedia;
    private final AdminAuditLogger auditLogger;
    private final TransactionTemplate transactionTemplate;
    private final AdminArtistCoverageCalculator coverageCalculator;
    private final Clock clock;

    public AdminArtistService(AdminGuard adminGuard, ArtistRepository artistRepository, WikimediaClient wikimediaClient,
            @Qualifier(CatalogConfig.WIKIMEDIA_CALLER) ThrottledCaller wikimediaCaller,
            WikimediaProperties wikimediaProperties, ArtistMediaResolver artistMedia, AdminAuditLogger auditLogger,
            TransactionTemplate transactionTemplate, AdminArtistCoverageCalculator coverageCalculator, Clock clock) {
        this.adminGuard = adminGuard;
        this.artistRepository = artistRepository;
        this.wikimediaClient = wikimediaClient;
        this.wikimediaCaller = wikimediaCaller;
        this.wikimediaProperties = wikimediaProperties;
        this.artistMedia = artistMedia;
        this.auditLogger = auditLogger;
        this.transactionTemplate = transactionTemplate;
        this.coverageCalculator = coverageCalculator;
        this.clock = clock;
    }

    public AdminArtistCoverageResponseDto coverage(Long adminId) {
        adminGuard.requireAdmin(adminId);
        return coverageCalculator.coverage();
    }

    // 검색어가 없으면 최근 등록 순, 있으면 이름 순
    @Transactional(readOnly = true)
    public AdminArtistPageResponseDto list(Long adminId, String q, int page, int size) {
        adminGuard.requireAdmin(adminId);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        String query = q == null ? "" : q.trim();
        Page<Artist> artists = query.isEmpty()
                ? artistRepository.findAll(PageRequest.of(Math.max(page, 0), safeSize, Sort.by(Sort.Direction.DESC, "id")))
                : artistRepository.findByNameContainingIgnoreCase(query,
                        PageRequest.of(Math.max(page, 0), safeSize, Sort.by("name", "id")));
        return new AdminArtistPageResponseDto(artists.getContent().stream().map(AdminArtistService::row).toList(),
                artists.getNumber(), artists.getSize(), artists.getTotalElements(), artists.getTotalPages());
    }

    @Transactional(readOnly = true)
    public AdminArtistDetailResponseDto detail(Long adminId, Long artistId) {
        adminGuard.requireAdmin(adminId);
        return detailOf(findArtist(artistId));
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public AdminArtistDetailResponseDto assignPhoto(Long adminId, Long artistId, String rawFileName) {
        User admin = adminGuard.requireAdmin(adminId);
        findArtist(artistId);
        CommonsFile file = verifiedFile(rawFileName, MediaKind.PHOTO);
        return inTransaction(artistId, artist -> {
            String previous = artist.getImageFile();
            artist.assignManualImage(file.fileName(), blankToNull(file.author()), file.licenseName(),
                    blankToNull(file.licenseUrl()), positiveOrNull(file.width()), positiveOrNull(file.height()),
                    LocalDateTime.now(clock));
            record(admin, AdminAuditAction.ARTIST_MEDIA_SET, artist, MediaKind.PHOTO, file.fileName(), previous, null);
            return detailOf(artist);
        });
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public AdminArtistDetailResponseDto assignBanner(Long adminId, Long artistId, String rawFileName, Integer focusY) {
        User admin = adminGuard.requireAdmin(adminId);
        findArtist(artistId);
        CommonsFile file = verifiedFile(rawFileName, MediaKind.BANNER);
        short focus = focusY == null ? Artist.DEFAULT_BANNER_FOCUS_Y : focusY.shortValue();
        return inTransaction(artistId, artist -> {
            String previous = artist.getBannerFile();
            artist.assignManualBanner(file.fileName(), blankToNull(file.author()), file.licenseName(),
                    blankToNull(file.licenseUrl()), focus, LocalDateTime.now(clock));
            record(admin, AdminAuditAction.ARTIST_MEDIA_SET, artist, MediaKind.BANNER, file.fileName(), previous,
                    (int) focus);
            return detailOf(artist);
        });
    }

    // 자동으로 고른 배경도 초점만 고치면 관리자 지정으로 잠금. 파일과 크레딧은 그대로
    @Transactional
    public AdminArtistDetailResponseDto changeBannerFocus(Long adminId, Long artistId, int focusY) {
        User admin = adminGuard.requireAdmin(adminId);
        Artist artist = findArtist(artistId);
        if (artist.getBannerFile() == null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "초점을 맞출 배경 사진이 없습니다.");
        }
        artist.assignManualBanner(artist.getBannerFile(), artist.getBannerAuthor(), artist.getBannerLicense(),
                artist.getBannerLicenseUrl(), (short) focusY, LocalDateTime.now(clock));
        record(admin, AdminAuditAction.ARTIST_MEDIA_SET, artist, MediaKind.BANNER, artist.getBannerFile(),
                artist.getBannerFile(), focusY);
        return detailOf(artist);
    }

    // 관리자 지정이 아니면 풀 잠금이 없어 오류
    @Transactional
    public AdminArtistDetailResponseDto release(Long adminId, Long artistId, MediaKind kind) {
        User admin = adminGuard.requireAdmin(adminId);
        Artist artist = findArtist(artistId);
        ArtistMediaSource source = kind == MediaKind.PHOTO ? artist.getImageSource() : artist.getBannerSource();
        if (source != ArtistMediaSource.MANUAL) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "관리자가 지정한 사진이 아닙니다.");
        }
        String previous = kind == MediaKind.PHOTO ? artist.getImageFile() : artist.getBannerFile();
        if (kind == MediaKind.PHOTO) {
            artist.releaseManualImage();
        } else {
            artist.releaseManualBanner();
        }
        record(admin, AdminAuditAction.ARTIST_MEDIA_RELEASE, artist, kind, null, previous, null);
        return detailOf(artist);
    }

    private AdminArtistDetailResponseDto inTransaction(Long artistId,
            Function<Artist, AdminArtistDetailResponseDto> change) {
        return transactionTemplate.execute(status -> change.apply(findArtist(artistId)));
    }

    // 파일이 있고, 자유 라이선스이며, 사진 형식과 크기가 맞는지 공용 API로 확인
    private CommonsFile verifiedFile(String rawFileName, MediaKind kind) {
        String fileName = commonsFileName(rawFileName);
        if (!wikimediaProperties.configured()) {
            throw new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE,
                    "WIKIMEDIA_USER_AGENT가 없어 위키미디어 파일을 확인할 수 없습니다.");
        }
        CommonsFile file;
        try {
            file = wikimediaCaller.call(() -> wikimediaClient.findFileLicense(fileName))
                    .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST,
                            "위키미디어 공용에서 파일을 찾지 못했습니다."));
        } catch (RestClientException | IllegalStateException e) {
            throw new BusinessException(ErrorCode.EXTERNAL_API_ERROR, "위키미디어 파일을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.");
        }
        if (!ImageLicensePolicy.isUsable(file.licenseName(), file.author())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "자유 라이선스(CC0·CC BY·CC BY-SA·퍼블릭 도메인)가 아니거나 작성자를 알 수 없는 파일입니다.");
        }
        if (!PHOTO_MIMES.contains(file.mime())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "JPEG·PNG 사진만 지정할 수 있습니다.");
        }
        if (kind == MediaKind.PHOTO && (file.width() < MIN_PHOTO_SIDE || file.height() < MIN_PHOTO_SIDE)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "프로필 사진은 가로·세로 300px 이상이어야 합니다.");
        }
        if (kind == MediaKind.BANNER && (file.width() < MIN_BANNER_WIDTH || file.width() <= file.height())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "배경 사진은 가로 1000px 이상의 가로 사진이어야 합니다.");
        }
        return file;
    }

    // 파일 이름, File: 접두사, 파일 페이지·Special:FilePath 주소를 모두 공용 파일 이름으로
    static String commonsFileName(String raw) {
        String value = raw == null ? "" : raw.trim();
        int wiki = value.indexOf("/wiki/");
        if (value.startsWith("http") && wiki >= 0) {
            value = value.substring(wiki + "/wiki/".length());
            int query = value.indexOf('?');
            value = query >= 0 ? value.substring(0, query) : value;
            value = URLDecoder.decode(value, StandardCharsets.UTF_8);
            if (value.startsWith("Special:FilePath/")) {
                value = value.substring("Special:FilePath/".length());
            }
        }
        for (String prefix : new String[] {"File:", "file:", "파일:"}) {
            if (value.startsWith(prefix)) {
                value = value.substring(prefix.length());
            }
        }
        value = value.replace('_', ' ').trim();
        if (value.isEmpty() || value.length() > MAX_FILE_NAME_LENGTH || value.matches(".*[/|#?\\[\\]{}<>].*")) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "위키미디어 파일 이름이나 파일 페이지 주소를 입력해주세요.");
        }
        return value;
    }

    private void record(User admin, AdminAuditAction action, Artist artist, MediaKind kind, String fileName,
            String previousFile, Integer focusY) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("kind", kind.name());
        details.put("artistName", artist.getName());
        if (fileName != null) {
            details.put("fileName", fileName);
        }
        if (previousFile != null) {
            details.put("previousFile", previousFile);
        }
        if (focusY != null) {
            details.put("focusY", focusY);
        }
        auditLogger.record(admin, action, AdminAuditTargetType.ARTIST, artist.getId(), null, null, details);
    }

    private Artist findArtist(Long artistId) {
        return artistRepository.findById(artistId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "아티스트를 찾을 수 없습니다."));
    }

    private AdminArtistDetailResponseDto detailOf(Artist artist) {
        return AdminArtistDetailResponseDto.of(artist, artistMedia.image(artist), artistMedia.banner(artist),
                artistMedia.fanartEnabled());
    }

    private static AdminArtistPageResponseDto.Row row(Artist artist) {
        return new AdminArtistPageResponseDto.Row(artist.getId(), artist.getItunesArtistId(), artist.getName(),
                artist.getImageStatus(), artist.getImageSource(), artist.getBannerStatus(), artist.getBannerSource(),
                artist.getFanartStatus(), artist.getMusicbrainzId() != null);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static Integer positiveOrNull(int value) {
        return value > 0 ? value : null;
    }
}
