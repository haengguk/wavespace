package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.media.MediaStorage;
import io.github.haengguk.wavespace.media.StoredObject;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

// 버킷의 avatars/ 아래에서 어느 회원도 가리키지 않는 사진을 지움.
// 업로드는 R2에 먼저 올리고 DB에 나중에 반영하므로, 막 올라간 객체를 지우지 않도록 하루 지난 것만 대상
@Service
public class AvatarOrphanCleanupService {

    static final String PREFIX = "avatars/";
    static final Duration GRACE = Duration.ofDays(1);
    // IN 절 길이 제한
    static final int CHUNK = 500;

    public record Result(int scanned, int orphaned, int deleted, int failed) {
    }

    private final MediaStorage mediaStorage;
    private final UserRepository userRepository;
    private final Clock clock;

    public AvatarOrphanCleanupService(MediaStorage mediaStorage, UserRepository userRepository, Clock clock) {
        this.mediaStorage = mediaStorage;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    public Result cleanup() {
        List<StoredObject> objects = mediaStorage.list(PREFIX);
        Instant cutoff = clock.instant().minus(GRACE);
        List<String> candidates = objects.stream()
                .filter(object -> object.lastModified() != null && object.lastModified().isBefore(cutoff))
                .map(StoredObject::key)
                .toList();

        int orphaned = 0;
        int deleted = 0;
        for (int from = 0; from < candidates.size(); from += CHUNK) {
            List<String> chunk = candidates.subList(from, Math.min(from + CHUNK, candidates.size()));
            Set<String> inUse = new HashSet<>(userRepository.findAvatarKeysIn(chunk));
            for (String key : chunk) {
                if (inUse.contains(key)) {
                    continue;
                }
                orphaned++;
                if (mediaStorage.delete(key)) {
                    deleted++;
                }
            }
        }
        return new Result(objects.size(), orphaned, deleted, orphaned - deleted);
    }
}
