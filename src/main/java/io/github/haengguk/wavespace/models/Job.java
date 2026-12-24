package io.github.haengguk.wavespace.models;

// 작업 목록 순서는 하루 예약 순서(곡 풀 확장 02:00 → 정리 03:20~03:50 → 외부 데이터 04:00~05:30)와 별개로 화면 구역 순서
public enum Job {
    CHART_SYNC("차트 동기화", JobGroup.EXTERNAL),
    CATALOG_REVALIDATE("곡 정보 재검증", JobGroup.EXTERNAL),
    RELEASE_SYNC("신보 수집", JobGroup.EXTERNAL),
    ARTIST_IMAGE_SYNC("아티스트 사진 수집", JobGroup.EXTERNAL),
    DIG_POOL_SYNC("디깅 대표곡 수집", JobGroup.EXTERNAL),
    CATALOG_EXPAND("곡 풀 확장", JobGroup.EXTERNAL),
    CONCERT_SYNC("공연 동기화(KOPIS)", JobGroup.EXTERNAL),
    WEEKLY_DIG("주간 디깅 생성", JobGroup.GENERATE),
    TASTE_NEIGHBOR_SYNC("취향 이웃 계산", JobGroup.GENERATE),
    SONG_VERSION_LINK("같은 곡 묶기", JobGroup.GENERATE),
    REFRESH_TOKEN_CLEANUP("로그인 토큰 정리", JobGroup.CLEANUP),
    EMAIL_TOKEN_CLEANUP("메일 토큰 정리", JobGroup.CLEANUP),
    STATS_RETENTION("통계 보관 정리", JobGroup.CLEANUP),
    AVATAR_ORPHAN_CLEANUP("프로필 사진 정리", JobGroup.CLEANUP);

    private final String label;
    private final JobGroup group;

    Job(String label, JobGroup group) {
        this.label = label;
        this.group = group;
    }

    public String label() {
        return label;
    }

    public JobGroup group() {
        return group;
    }

    // 외부 API를 부르는 작업과 생성 작업만 관리 화면에서 바로 실행. 생성 작업은 배포한 주의 첫 실행과 확인용.
    // 사진 정리는 R2를 부르므로 배포 뒤 권한 확인용으로 함께 허용
    public boolean manuallyRunnable() {
        return group == JobGroup.EXTERNAL || group == JobGroup.GENERATE || this == AVATAR_ORPHAN_CLEANUP;
    }
}
