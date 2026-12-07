package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 외부 데이터 증분 동기화 기준일. 실행이 끝까지 성공했을 때만 전진
@Entity
@Getter
@NoArgsConstructor
@Table(name = "external_sync_cursors")
public class ExternalSyncCursor {

    @Id
    @Column(length = 64)
    private String name;

    @Column(nullable = false)
    private LocalDate cursorDate;

    @Column(nullable = false)
    private LocalDateTime succeededAt;

    public ExternalSyncCursor(String name, LocalDate cursorDate, LocalDateTime succeededAt) {
        this.name = name;
        this.cursorDate = cursorDate;
        this.succeededAt = succeededAt;
    }

    public void advance(LocalDate cursorDate, LocalDateTime succeededAt) {
        this.cursorDate = cursorDate;
        this.succeededAt = succeededAt;
    }
}
