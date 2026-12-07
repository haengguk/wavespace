package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRun;
import io.github.haengguk.wavespace.models.JobRunStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface JobRunRepository extends JpaRepository<JobRun, Long> {

    Optional<JobRun> findFirstByJobAndStatusOrderByStartedAtDescIdDesc(Job job, JobRunStatus status);

    Optional<JobRun> findFirstByJobAndStatusNotOrderByStartedAtDescIdDesc(Job job, JobRunStatus status);

    Optional<JobRun> findFirstByJobAndStatusInOrderByStartedAtDescIdDesc(Job job, Collection<JobRunStatus> statuses);

    List<JobRun> findByJobOrderByStartedAtDescIdDesc(Job job, Pageable pageable);

    List<JobRun> findByJobAndStatusInOrderByStartedAtDescIdDesc(Job job, Collection<JobRunStatus> statuses,
            Pageable pageable);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update JobRun run set run.status = FAILED,
                run.finishedAt = :now, run.summary = :summary
            where run.status = RUNNING
            """)
    int closeRunning(@Param("now") LocalDateTime now, @Param("summary") String summary);

    @Transactional
    @Modifying
    @Query("delete from JobRun run where run.startedAt < :cutoff")
    int deleteStartedBefore(@Param("cutoff") LocalDateTime cutoff);
}
