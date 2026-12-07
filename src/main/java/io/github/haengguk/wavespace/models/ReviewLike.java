package io.github.haengguk.wavespace.models;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "review_likes", uniqueConstraints = {
        @UniqueConstraint(columnNames = { "user_id", "review_id" })
})
public class ReviewLike {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "review_id")
    private Review review;

    // V36 이전 좋아요 중 알림으로 복원하지 못한 행은 null(시각 모름)
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    public ReviewLike(User user, Review review, LocalDateTime createdAt) {
        this.user = user;
        this.review = review;
        this.createdAt = createdAt;
    }
}
