package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Objects;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "artists", uniqueConstraints = @UniqueConstraint(
        name = "uk_artists_itunes_artist_id", columnNames = "itunes_artist_id"))
public class Artist {

    public static final short DEFAULT_BANNER_FOCUS_Y = 30;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "itunes_artist_id", nullable = false)
    private Long itunesArtistId;

    @Column(nullable = false)
    private String name;

    // 위키데이터 항목. ID가 연결되지 않은 아티스트는 null
    @Column(length = 32)
    private String wikidataId;

    // 위키미디어 공용 파일 이름. 주소는 프론트가 만든다.
    @Column(length = 512)
    private String imageFile;
    @Column(length = 512)
    private String imageAuthor;
    @Column(length = 128)
    private String imageLicense;
    @Column(length = 512)
    private String imageLicenseUrl;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ArtistImageStatus imageStatus = ArtistImageStatus.PENDING;
    private LocalDateTime imageCheckedAt;
    // MANUAL이면 배치가 사진 칸을 덮어쓰지 않음
    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private ArtistMediaSource imageSource;
    private Integer imageWidth;
    private Integer imageHeight;

    // 머리말 배경으로 쓰는 위키미디어 공용 가로 사진. 크레딧 칸은 프로필 사진과 같은 규칙
    @Column(length = 512)
    private String bannerFile;
    @Column(length = 512)
    private String bannerAuthor;
    @Column(length = 128)
    private String bannerLicense;
    @Column(length = 512)
    private String bannerLicenseUrl;
    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private ArtistMediaSource bannerSource;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ArtistImageStatus bannerStatus = ArtistImageStatus.PENDING;
    // 세로 잘림 기준점(0 위 ~ 100 아래). 인물 얼굴이 위쪽에 오는 경우가 많아 기본 30
    @Column(name = "banner_focus_y", nullable = false)
    private short bannerFocusY = DEFAULT_BANNER_FOCUS_Y;
    private LocalDateTime bannerCheckedAt;

    // Fanart.tv 공식 CDN 주소. 키를 비우면 응답에서만 빠지고 값은 남음
    @Setter(AccessLevel.NONE)
    @Column(length = 512)
    private String fanartThumbUrl;
    @Setter(AccessLevel.NONE)
    @Column(length = 512)
    private String fanartBackgroundUrl;
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ArtistImageStatus fanartStatus = ArtistImageStatus.PENDING;
    @Setter(AccessLevel.NONE)
    private LocalDateTime fanartCheckedAt;

    // setlist.fm 조회용. 값과 출처는 함께 비거나 함께 채워짐
    @Setter(AccessLevel.NONE)
    @Column(length = 36)
    private String musicbrainzId;
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private MbidSource mbidSource;
    @Setter(AccessLevel.NONE)
    private LocalDateTime mbidCheckedAt;
    // 신보 확인 순회 차례 판단용
    private LocalDateTime releasesCheckedAt;

    // 위키데이터 정보 카드. 사진과 같은 조회에서 채우고, 위키데이터 항목이 없으면 NONE으로 모두 비움
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(name = "info_kind", length = 8)
    private ArtistInfoKind infoKind;
    @Setter(AccessLevel.NONE)
    private LocalDate beginDate;
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(length = 8)
    private DatePrecision beginPrecision;
    @Setter(AccessLevel.NONE)
    @Column(name = "origin_label")
    private String originLabel;
    @Setter(AccessLevel.NONE)
    @Column(name = "website_url", length = 512)
    private String websiteUrl;
    @Setter(AccessLevel.NONE)
    @Column(name = "instagram_handle", length = 30)
    private String instagramHandle;
    @Setter(AccessLevel.NONE)
    @Column(name = "youtube_channel_id", length = 24)
    private String youtubeChannelId;
    @Setter(AccessLevel.NONE)
    @Column(name = "x_handle", length = 15)
    private String xHandle;
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(name = "info_status", nullable = false, length = 16)
    private ArtistImageStatus infoStatus = ArtistImageStatus.PENDING;
    @Setter(AccessLevel.NONE)
    private LocalDateTime infoCheckedAt;

    // ListenBrainz 비슷한 아티스트 수집 상태. 목록은 artist_similars
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(name = "similar_status", nullable = false, length = 16)
    private ArtistImageStatus similarStatus = ArtistImageStatus.PENDING;
    @Setter(AccessLevel.NONE)
    private LocalDateTime similarCheckedAt;
    // MusicBrainz 링크까지 써서 이은 시각. 이미 아는 MBID로만 이었으면 비어 있고, 시드가 되거나 화면을 열면 한 번 더 모음
    @Setter(AccessLevel.NONE)
    private LocalDateTime similarLinkedAt;

    // 디깅 대표곡 수집 상태. 목록은 artist_dig_tracks
    @Setter(AccessLevel.NONE)
    @Enumerated(EnumType.STRING)
    @Column(name = "dig_status", nullable = false, length = 16)
    private ArtistImageStatus digStatus = ArtistImageStatus.PENDING;
    @Setter(AccessLevel.NONE)
    private LocalDateTime digCheckedAt;

    // 앨범 저작권 표기에서 레이블·유통사를 읽은 시각. 목록은 artist_labels이고 SQL로만 갱신하므로
    // 다른 필드를 저장할 때 예전 값으로 덮어쓰지 않도록 읽기 전용
    @Setter(AccessLevel.NONE)
    @Column(name = "labels_checked_at", insertable = false, updatable = false)
    private LocalDateTime labelsCheckedAt;

    public Artist(Long itunesArtistId, String name) {
        this.itunesArtistId = itunesArtistId;
        this.name = name;
    }

    public void applyFoundImage(String wikidataId, String file, String author, String license, String licenseUrl,
            LocalDateTime checkedAt) {
        applyFoundImage(wikidataId, file, author, license, licenseUrl, null, null, checkedAt);
    }

    // 관리자 지정 사진은 위키데이터 ID와 확인 시각만 갱신
    public void applyFoundImage(String wikidataId, String file, String author, String license, String licenseUrl,
            Integer width, Integer height, LocalDateTime checkedAt) {
        this.wikidataId = wikidataId;
        this.imageCheckedAt = checkedAt;
        if (imageSource == ArtistMediaSource.MANUAL) {
            return;
        }
        this.imageFile = file;
        this.imageAuthor = author;
        this.imageLicense = license;
        this.imageLicenseUrl = licenseUrl;
        this.imageWidth = width;
        this.imageHeight = height;
        this.imageSource = ArtistMediaSource.WIKIMEDIA;
        this.imageStatus = ArtistImageStatus.FOUND;
    }

    public void applyFoundBanner(String file, String author, String license, String licenseUrl,
            LocalDateTime checkedAt) {
        this.bannerCheckedAt = checkedAt;
        if (bannerSource == ArtistMediaSource.MANUAL) {
            return;
        }
        if (!file.equals(bannerFile)) {
            this.bannerFocusY = DEFAULT_BANNER_FOCUS_Y;
        }
        this.bannerFile = file;
        this.bannerAuthor = author;
        this.bannerLicense = license;
        this.bannerLicenseUrl = licenseUrl;
        this.bannerSource = ArtistMediaSource.WIKIMEDIA;
        this.bannerStatus = ArtistImageStatus.FOUND;
    }

    public void applyNoBanner(LocalDateTime checkedAt) {
        this.bannerCheckedAt = checkedAt;
        if (bannerSource == ArtistMediaSource.MANUAL) {
            return;
        }
        this.bannerFile = null;
        this.bannerAuthor = null;
        this.bannerLicense = null;
        this.bannerLicenseUrl = null;
        this.bannerSource = null;
        this.bannerFocusY = DEFAULT_BANNER_FOCUS_Y;
        this.bannerStatus = ArtistImageStatus.NONE;
    }

    // 둘 다 없으면 NONE. 주소 검증은 수집 쪽 책임
    public void applyFanart(String thumbUrl, String backgroundUrl, LocalDateTime checkedAt) {
        this.fanartThumbUrl = thumbUrl;
        this.fanartBackgroundUrl = backgroundUrl;
        this.fanartStatus = thumbUrl == null && backgroundUrl == null ? ArtistImageStatus.NONE : ArtistImageStatus.FOUND;
        this.fanartCheckedAt = checkedAt;
    }

    // Fanart.tv·ListenBrainz는 MBID로만 찾으므로 MBID가 바뀌면 이전 결과는 다른 아티스트 것일 수 있음.
    // 비슷한 아티스트는 새 MBID로 바로 다시 받도록 대기 상태로
    private void resetMusicbrainzResults() {
        this.fanartThumbUrl = null;
        this.fanartBackgroundUrl = null;
        this.fanartStatus = ArtistImageStatus.PENDING;
        this.fanartCheckedAt = null;
        this.similarStatus = ArtistImageStatus.PENDING;
        this.similarCheckedAt = null;
        this.similarLinkedAt = null;
    }

    // mbid가 null이면 연결 해제. 수동 지정 값은 배치가 덮어쓰지 않음
    public void recordMusicbrainzId(String mbid, MbidSource source, LocalDateTime checkedAt) {
        if (mbidSource == MbidSource.MANUAL) {
            return;
        }
        if (!Objects.equals(musicbrainzId, mbid)) {
            resetMusicbrainzResults();
        }
        this.musicbrainzId = mbid;
        this.mbidSource = mbid == null ? null : source;
        this.mbidCheckedAt = checkedAt;
    }

    // MusicBrainz를 확인하지 못한 실행. 위키데이터에서 온 값만 위키데이터 결과로 해제
    public void recordMusicbrainzIdMissingOnWikidata(LocalDateTime checkedAt) {
        if (mbidSource == MbidSource.MANUAL) {
            return;
        }
        if (mbidSource == MbidSource.WIKIDATA) {
            resetMusicbrainzResults();
            this.musicbrainzId = null;
            this.mbidSource = null;
        }
        this.mbidCheckedAt = checkedAt;
    }

    // 관리자 지정. 배치와 즉시 수집이 덮어쓰지 않고, 응답에서 Fanart.tv보다 앞섬
    public void assignManualImage(String file, String author, String license, String licenseUrl, Integer width,
            Integer height, LocalDateTime assignedAt) {
        this.imageFile = file;
        this.imageAuthor = author;
        this.imageLicense = license;
        this.imageLicenseUrl = licenseUrl;
        this.imageWidth = width;
        this.imageHeight = height;
        this.imageSource = ArtistMediaSource.MANUAL;
        this.imageStatus = ArtistImageStatus.FOUND;
        this.imageCheckedAt = assignedAt;
    }

    public void assignManualBanner(String file, String author, String license, String licenseUrl, short focusY,
            LocalDateTime assignedAt) {
        this.bannerFile = file;
        this.bannerAuthor = author;
        this.bannerLicense = license;
        this.bannerLicenseUrl = licenseUrl;
        this.bannerFocusY = focusY;
        this.bannerSource = ArtistMediaSource.MANUAL;
        this.bannerStatus = ArtistImageStatus.FOUND;
        this.bannerCheckedAt = assignedAt;
    }

    // 잠금 해제. 대기 상태로 돌려 다음 수집이 자동으로 다시 고름
    public void releaseManualImage() {
        this.imageFile = null;
        this.imageAuthor = null;
        this.imageLicense = null;
        this.imageLicenseUrl = null;
        this.imageWidth = null;
        this.imageHeight = null;
        this.imageSource = null;
        this.imageStatus = ArtistImageStatus.PENDING;
        this.imageCheckedAt = null;
    }

    public void releaseManualBanner() {
        this.bannerFile = null;
        this.bannerAuthor = null;
        this.bannerLicense = null;
        this.bannerLicenseUrl = null;
        this.bannerSource = null;
        this.bannerFocusY = DEFAULT_BANNER_FOCUS_Y;
        this.bannerStatus = ArtistImageStatus.PENDING;
        this.bannerCheckedAt = null;
    }

    // 사진이 없거나 쓸 수 없는 라이선스일 때. 이전에 찾은 사진 정보는 함께 지운다.
    public void applyNoImage(String wikidataId, LocalDateTime checkedAt) {
        this.wikidataId = wikidataId;
        this.imageCheckedAt = checkedAt;
        if (imageSource == ArtistMediaSource.MANUAL) {
            return;
        }
        this.imageFile = null;
        this.imageAuthor = null;
        this.imageLicense = null;
        this.imageLicenseUrl = null;
        this.imageWidth = null;
        this.imageHeight = null;
        this.imageSource = null;
        this.imageStatus = ArtistImageStatus.NONE;
    }

    public void applyInfo(ArtistInfoKind kind, LocalDate beginDate, DatePrecision beginPrecision, String originLabel,
            String websiteUrl, String instagramHandle, String youtubeChannelId, String xHandle,
            LocalDateTime checkedAt) {
        this.infoKind = kind;
        this.beginDate = beginDate;
        this.beginPrecision = beginDate == null ? null : beginPrecision;
        this.originLabel = originLabel;
        this.websiteUrl = websiteUrl;
        this.instagramHandle = instagramHandle;
        this.youtubeChannelId = youtubeChannelId;
        this.xHandle = xHandle;
        this.infoStatus = ArtistImageStatus.FOUND;
        this.infoCheckedAt = checkedAt;
    }

    // 위키데이터 항목이 없어졌거나 처음부터 없을 때. 이전에 읽은 값은 함께 지움
    public void applyNoInfo(LocalDateTime checkedAt) {
        applyInfo(null, null, null, null, null, null, null, null, checkedAt);
        this.infoStatus = ArtistImageStatus.NONE;
    }

    // linked는 MusicBrainz 링크까지 써서 이었는지 여부
    public void applySimilarChecked(boolean found, boolean linked, LocalDateTime checkedAt) {
        this.similarStatus = found ? ArtistImageStatus.FOUND : ArtistImageStatus.NONE;
        this.similarCheckedAt = checkedAt;
        this.similarLinkedAt = linked ? checkedAt : null;
    }

    // 비슷한 아티스트 조회가 실패했을 때. 대기 상태로 두고 시도한 시각만 남겨 뒤로 미룸
    public void applySimilarFailed(LocalDateTime failedAt) {
        this.similarCheckedAt = failedAt;
    }

    public void applyDigChecked(boolean found, LocalDateTime checkedAt) {
        this.digStatus = found ? ArtistImageStatus.FOUND : ArtistImageStatus.NONE;
        this.digCheckedAt = checkedAt;
    }

    // 조회 응답에 아티스트가 없을 때. 상태는 두고 확인 시각만 남겨 뒤로 미룸.
    // 한 번도 모으지 못한 채 두 번 빠지면 NONE. PENDING으로 남으면 이 아티스트가 이어진 디깅이 계속 수집 중으로 보임
    public void applyDigMissing(LocalDateTime checkedAt) {
        if (digStatus == ArtistImageStatus.PENDING && digCheckedAt != null) {
            this.digStatus = ArtistImageStatus.NONE;
        }
        this.digCheckedAt = checkedAt;
    }

    // 조회가 실패했을 때. 확인한 것이 없어 시도한 시각만 남겨 뒤로 미룸
    public void applyDigFailed(LocalDateTime failedAt) {
        this.digCheckedAt = failedAt;
    }
}
