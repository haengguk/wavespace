package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.CatalogSyncProperties;
import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.ConcertSyncProperties;
import io.github.haengguk.wavespace.config.DigPoolProperties;
import io.github.haengguk.wavespace.config.DigWeeklyProperties;
import io.github.haengguk.wavespace.config.ReleaseSyncProperties;
import io.github.haengguk.wavespace.config.SongVersionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.media.MediaProperties;
import io.github.haengguk.wavespace.services.AvatarOrphanCleanupJob;
import io.github.haengguk.wavespace.models.Job;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.EnumMap;
import java.util.Map;

// @Scheduled와 같은 설정값·기본값을 읽어 화면의 예약 시각이 실제 등록과 어긋나지 않게 함
@Component
public class JobSchedules {

    // 정리 작업의 @Scheduled zone과 같은 값
    private static final ZoneId CLEANUP_ZONE = ZoneId.of("Asia/Seoul");
    private static final String CATALOG_OFF = "이 서버에서는 카탈로그 동기화가 꺼져 있습니다(app.catalog.sync.enabled).";
    private static final String RELEASES_OFF = "이 서버에서는 신보 수집이 꺼져 있습니다(app.catalog.releases.enabled).";
    private static final String EXPAND_OFF = "이 서버에서는 곡 풀 확장이 꺼져 있습니다(app.catalog.expand.enabled).";
    private static final String CONCERT_OFF = "이 서버에서는 공연 동기화가 꺼져 있습니다(app.concert.sync.enabled).";
    private static final String MEDIA_OFF = "이 서버에서는 사진 저장소가 꺼져 있습니다(app.media.enabled).";
    private static final String WEEKLY_DIG_OFF = "이 서버에서는 주간 디깅 배치가 꺼져 있습니다(app.dig.weekly.enabled).";
    private static final String TASTE_OFF = "이 서버에서는 취향 이웃 계산이 꺼져 있습니다(app.taste.sync-enabled).";
    private static final String VERSIONS_OFF = "이 서버에서는 같은 곡 묶기가 꺼져 있습니다(app.song-versions.sync-enabled).";
    private static final Duration EARLY_FIRE = Duration.ofSeconds(10);
    // 매일, 매주, 매달 도는 예약. 가까운 기간부터 봐서 자주 도는 식도 짧게 훑음
    private static final int[] LOOKBACK_DAYS = {1, 8, 32};
    private static final String[] DAY_NAMES = {"월", "화", "수", "목", "금", "토", "일"};
    private static final String[] DAY_CODES = {"MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"};

    public record JobSchedule(String cron, ZoneId zone, boolean enabled, String disabledReason) {

        static JobSchedule on(String cron, ZoneId zone) {
            return new JobSchedule(cron, zone, true, null);
        }

        static JobSchedule of(String cron, ZoneId zone, String disabledReason) {
            return new JobSchedule(cron, zone, disabledReason == null, disabledReason);
        }

        // 다음 실행 시각을 서비스 시간대(한국)로. 꺼져 있으면 null
        public LocalDateTime nextRunAt(LocalDateTime now) {
            if (!enabled) {
                return null;
            }
            ZonedDateTime next = CronExpression.parse(cron)
                    .next(now.atZone(ClockConfig.SERVICE_ZONE).withZoneSameInstant(zone));
            return next == null ? null : next.withZoneSameInstant(ClockConfig.SERVICE_ZONE).toLocalDateTime();
        }

        // now에 울린 예약의 시각. 예약 스레드가 밀리면 now보다 한참 앞이고, 타이머가 조금 일찍 울리면 now보다 뒤.
        // 두 서버가 같은 예약에서 같은 값을 얻어야 하므로 식에서 계산. 한 달 안에 없으면 null
        public LocalDateTime firedAt(LocalDateTime now) {
            CronExpression expression = CronExpression.parse(cron);
            ZonedDateTime limit = now.plus(EARLY_FIRE).atZone(ClockConfig.SERVICE_ZONE).withZoneSameInstant(zone);
            for (int days : LOOKBACK_DAYS) {
                ZonedDateTime latest = null;
                ZonedDateTime next = expression.next(limit.minusDays(days));
                while (next != null && !next.isAfter(limit)) {
                    latest = next;
                    next = expression.next(next);
                }
                if (latest != null) {
                    return latest.withZoneSameInstant(ClockConfig.SERVICE_ZONE).toLocalDateTime();
                }
            }
            return null;
        }

        // "초 분 시 * * *"는 "매일 HH:MM", 요일 하나를 정한 식은 "매주 일요일 HH:MM", 나머지는 식 그대로
        public String label() {
            String[] fields = cron.trim().split("\s+");
            if (fields.length != 6 || !"0".equals(fields[0]) || !isNumber(fields[1]) || !isNumber(fields[2])
                    || !"*".equals(fields[3]) || !"*".equals(fields[4])) {
                return cron;
            }
            String time = "%02d:%02d".formatted(Integer.parseInt(fields[2]), Integer.parseInt(fields[1]));
            if ("*".equals(fields[5])) {
                return "매일 " + time;
            }
            String day = dayName(fields[5]);
            return day == null ? cron : "매주 %s요일 %s".formatted(day, time);
        }

        // 요일 이름(MON~SUN) 또는 숫자(0·7=일요일, 1=월요일)
        private static String dayName(String field) {
            String upper = field.toUpperCase();
            for (int i = 0; i < DAY_CODES.length; i++) {
                if (DAY_CODES[i].equals(upper)) {
                    return DAY_NAMES[i];
                }
            }
            if (isNumber(field) && field.length() == 1) {
                int number = Integer.parseInt(field);
                return number == 0 || number == 7 ? DAY_NAMES[6] : number <= 6 ? DAY_NAMES[number - 1] : null;
            }
            return null;
        }

        private static boolean isNumber(String field) {
            return field.chars().allMatch(Character::isDigit) && !field.isEmpty();
        }
    }

    private final Map<Job, JobSchedule> schedules = new EnumMap<>(Job.class);

    public JobSchedules(
            CatalogSyncProperties catalog,
            ReleaseSyncProperties releases,
            ConcertSyncProperties concert,
            DigPoolProperties dig,
            CatalogExpandProperties expand,
            DigWeeklyProperties weeklyDig,
            TasteProperties taste,
            SongVersionProperties songVersions,
            MediaProperties media,
            @Value("${app.auth.cleanup-cron:0 20 3 * * *}") String refreshTokenCron,
            @Value("${app.mail.token-cleanup-cron:0 40 3 * * *}") String emailTokenCron,
            @Value("${app.admin.retention-cron:0 50 3 * * *}") String retentionCron,
            @Value("${app.media.orphan-cleanup-cron:" + AvatarOrphanCleanupJob.DEFAULT_CRON + "}") String avatarCleanupCron) {
        ZoneId catalogZone = ZoneId.of(catalog.zone());
        String catalogOff = catalog.enabled() ? null : CATALOG_OFF;
        schedules.put(Job.CHART_SYNC, JobSchedule.of(catalog.chartCron(), catalogZone, catalogOff));
        schedules.put(Job.CATALOG_REVALIDATE, JobSchedule.of(catalog.revalidateCron(), catalogZone, catalogOff));
        schedules.put(Job.RELEASE_SYNC, JobSchedule.of(releases.cron(), catalogZone,
                catalogOff != null ? catalogOff : releases.enabled() ? null : RELEASES_OFF));
        schedules.put(Job.ARTIST_IMAGE_SYNC, JobSchedule.of(catalog.artistImageCron(), catalogZone, catalogOff));
        schedules.put(Job.DIG_POOL_SYNC, JobSchedule.of(dig.cron(), catalogZone, catalogOff));
        schedules.put(Job.CATALOG_EXPAND, JobSchedule.of(expand.cron(), catalogZone,
                catalogOff != null ? catalogOff : expand.enabled() ? null : EXPAND_OFF));
        schedules.put(Job.CONCERT_SYNC, JobSchedule.of(concert.cron(), ZoneId.of(concert.zone()),
                concert.enabled() ? null : CONCERT_OFF));
        // WeeklyDigJob의 @Scheduled zone과 같은 서비스 시간대
        schedules.put(Job.WEEKLY_DIG, JobSchedule.of(weeklyDig.cron(), ClockConfig.SERVICE_ZONE,
                weeklyDig.enabled() ? null : WEEKLY_DIG_OFF));
        // TasteNeighborJob의 @Scheduled zone과 같은 서비스 시간대
        schedules.put(Job.TASTE_NEIGHBOR_SYNC, JobSchedule.of(taste.syncCron(), ClockConfig.SERVICE_ZONE,
                taste.syncEnabled() ? null : TASTE_OFF));
        // SongVersionJob의 @Scheduled zone과 같은 서비스 시간대
        schedules.put(Job.SONG_VERSION_LINK, JobSchedule.of(songVersions.syncCron(), ClockConfig.SERVICE_ZONE,
                songVersions.syncEnabled() ? null : VERSIONS_OFF));
        schedules.put(Job.REFRESH_TOKEN_CLEANUP, JobSchedule.on(refreshTokenCron, CLEANUP_ZONE));
        schedules.put(Job.EMAIL_TOKEN_CLEANUP, JobSchedule.on(emailTokenCron, CLEANUP_ZONE));
        schedules.put(Job.STATS_RETENTION, JobSchedule.on(retentionCron, CLEANUP_ZONE));
        schedules.put(Job.AVATAR_ORPHAN_CLEANUP, JobSchedule.of(avatarCleanupCron, CLEANUP_ZONE,
                media.enabled() ? null : MEDIA_OFF));
    }

    public JobSchedule of(Job job) {
        return schedules.get(job);
    }
}
