package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 사용자·곡당 한 건. 쓰기는 동시 요청에도 유니크 충돌이 나지 않도록 DigFeedbackRepository.upsert로만 함.
// 출처 열은 서버 검증을 통과한 값만 담기고, 검증에 실패하면 source까지 모두 비움
@Entity
@Getter
@NoArgsConstructor
@Table(name = "dig_feedback")
public class DigFeedback {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "song_id", nullable = false)
    private Long songId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private DigAction action;

    @Enumerated(EnumType.STRING)
    @Column(length = 24)
    private DigSource source;

    // artists.id. 요청에는 iTunes 아티스트 ID로 오고 검증 때 바꿈
    @Column(name = "seed_artist_id")
    private Long seedArtistId;

    // 시드를 알게 된 경로. 시드가 확인된 판단에만 있고, 종류를 남기기 전 기록은 null
    @Enumerated(EnumType.STRING)
    @Column(name = "seed_kind", length = 16)
    private DigSeedKind seedKind;

    @Column(name = "via_user_id")
    private Long viaUserId;

    @Column(name = "via_list_id")
    private Long viaListId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
