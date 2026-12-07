package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ExternalSyncCursor;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExternalSyncCursorRepository extends JpaRepository<ExternalSyncCursor, String> {
}
