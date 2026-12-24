package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.SongVersionRepository;
import io.github.haengguk.wavespace.repositories.SongVersionRepository.SongVersion;
import io.github.haengguk.wavespace.services.SongVersionMatcher.Link;
import jakarta.persistence.EntityManager;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

// 같은 곡의 다른 판 묶음. 리뷰는 원래 곡에 두고, 묶음의 모든 판에 합친 평가 수와 평균을 저장
@Slf4j
@Service
public class SongVersionService {

    // conflicts는 한 사람이 양쪽을 모두 평가해 묶지 않은 곡
    public record LinkResult(int checked, int linked, int conflicts) {
    }

    private enum LinkOutcome {
        LINKED, CONFLICT, CHANGED
    }

    private final SongVersionRepository versionRepository;
    private final SongRepository songRepository;
    private final ReviewRepository reviewRepository;
    private final TransactionTemplate transactionTemplate;
    private final EntityManager entityManager;

    public SongVersionService(SongVersionRepository versionRepository, SongRepository songRepository,
            ReviewRepository reviewRepository, TransactionTemplate transactionTemplate, EntityManager entityManager) {
        this.versionRepository = versionRepository;
        this.songRepository = songRepository;
        this.reviewRepository = reviewRepository;
        this.transactionTemplate = transactionTemplate;
        this.entityManager = entityManager;
    }

    // 묶이면 합친 평가 수와 평균까지 담아 반환
    @Transactional
    public Song saveNew(Song song) {
        Song saved = songRepository.saveAndFlush(song);
        if (linkSaved(List.of(saved)) > 0) {
            entityManager.refresh(saved);
        }
        return saved;
    }

    // 방금 저장한 곡을 같은 곡과 묶음. 저장이 되돌려지면 묶음도 함께 되돌리도록 호출자 트랜잭션 안에서만 실행. 반환값은 묶은 곡 수
    @Transactional(propagation = Propagation.MANDATORY)
    public int linkSaved(Collection<Song> savedSongs) {
        Set<Long> trackIds = savedSongs.stream().map(Song::getItunesTrackId).collect(Collectors.toSet());
        Set<Long> artistIds = savedSongs.stream().map(Song::getItunesArtistId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        List<SongVersion> songs = versionRepository.findComparableByArtists(artistIds);
        Set<Long> savedIds = songs.stream().filter(song -> trackIds.contains(song.itunesTrackId()))
                .map(SongVersion::id)
                .collect(Collectors.toSet());
        List<Link> links = SongVersionMatcher.findLinks(songs).stream()
                .filter(link -> savedIds.contains(link.songId()) || savedIds.contains(link.baseId()))
                .toList();
        if (links.isEmpty()) {
            return 0;
        }
        // 짝마다 따로 잠그면 여러 곡을 번호 순으로 잠그는 재검증과 엇갈릴 수 있어 한 번에 잠금
        lockVersions(links.stream().flatMap(link -> Stream.of(link.baseId(), link.songId())).distinct().toList());
        return (int) links.stream().filter(link -> apply(link) == LinkOutcome.LINKED).count();
    }

    // 하루 한 번 점검. 곡 행을 오래 잠그지 않도록 묶을 때마다 짧은 트랜잭션
    public LinkResult linkAll() {
        List<SongVersion> songs = versionRepository.findComparable();
        int linked = 0;
        int conflicts = 0;
        for (Link link : SongVersionMatcher.findLinks(songs)) {
            LinkOutcome outcome = transactionTemplate.execute(status -> {
                lockVersions(List.of(link.baseId(), link.songId()));
                return apply(link);
            });
            if (outcome == LinkOutcome.LINKED) {
                linked++;
            } else if (outcome == LinkOutcome.CONFLICT) {
                conflicts++;
            }
        }
        LinkResult result = new LinkResult(songs.size(), linked, conflicts);
        log.info("같은 곡 묶기 완료: 곡 {}개 확인, {}곡 묶음, 한 사람이 양쪽에 평가해 묶지 않은 곡 {}개", result.checked(),
                result.linked(), result.conflicts());
        return result;
    }

    // 평가를 함께 세는 곡 번호. 혼자이거나 없는 곡은 자기 번호 하나
    public List<Long> versionIds(Long songId) {
        List<Long> ids = versionRepository.findVersionIds(List.of(songId));
        return ids.isEmpty() ? List.of(songId) : ids;
    }

    // 아직 저장하지 않은 곡과 같은 곡으로 저장된 기준 곡의 번호. 저장하면 묶일 곡과 같은 기준
    public Optional<Long> findSavedVersion(Song unsaved) {
        if (unsaved.getItunesArtistId() == null || unsaved.getDurationMs() == null) {
            return Optional.empty();
        }
        return SongVersionMatcher.findBase(unsaved,
                versionRepository.findComparableByArtists(List.of(unsaved.getItunesArtistId())));
    }

    // 곡들과 같은 묶음의 모든 판을 번호 순으로 잠금. 잠금을 기다리는 사이 묶음에 들어온 판이 있으면 이어서 잠금
    @Transactional(propagation = Propagation.MANDATORY)
    public List<Long> lockVersions(Collection<Long> songIds) {
        Set<Long> locked = new HashSet<>();
        while (true) {
            List<Long> versionIds = versionRepository.findVersionIds(songIds);
            List<Long> unlocked = new ArrayList<>(versionIds);
            unlocked.removeAll(locked);
            if (unlocked.isEmpty()) {
                return versionIds;
            }
            versionRepository.lock(unlocked);
            locked.addAll(unlocked);
        }
    }

    // 짝을 고른 뒤 잠그기까지 다른 트랜잭션이 먼저 묶었을 수 있어 다시 확인. 그 곡은 다음 점검에서 처리
    private LinkOutcome apply(Link link) {
        Long baseGroupId = versionRepository.findGroupId(link.baseId());
        if (versionRepository.findGroupId(link.songId()) != null
                || (baseGroupId != null && baseGroupId != link.baseId())) {
            return LinkOutcome.CHANGED;
        }
        List<Long> versionIds = versionRepository.findVersionIds(List.of(link.baseId(), link.songId()));
        if (versionRepository.isRatedTwiceBySomeone(versionIds)) {
            return LinkOutcome.CONFLICT;
        }
        versionRepository.group(link.baseId(), versionIds);
        ReviewStats stats = reviewRepository.findStatsBySongIds(versionIds);
        versionRepository.saveStats(versionIds, stats.reviewCount(), stats.storedAverage());
        return LinkOutcome.LINKED;
    }
}
