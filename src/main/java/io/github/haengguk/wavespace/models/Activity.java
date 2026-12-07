package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 피드와 프로필 최근 활동의 기록. 내용은 읽을 때 원본 리뷰·글·리스트에서 가져오므로 수정해도 기록은 그대로 둠.
@Entity
@Getter
@NoArgsConstructor
@Table(name = "activities")
public class Activity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "actor_id", nullable = false)
    private User actor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ActivityType type;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "review_id")
    private Review review;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "post_id")
    private Post post;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "list_id")
    private MusicList musicList;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public static Activity ofReview(Review review) {
        Activity activity = new Activity();
        activity.actor = review.getUser();
        activity.type = ActivityType.REVIEW;
        activity.review = review;
        activity.createdAt = review.getCreatedAt();
        return activity;
    }

    public static Activity ofList(MusicList list) {
        Activity activity = new Activity();
        activity.actor = list.getUser();
        activity.type = ActivityType.LIST;
        activity.musicList = list;
        activity.createdAt = list.getCreatedAt();
        return activity;
    }

    public static Activity ofPost(Post post) {
        Activity activity = new Activity();
        activity.actor = post.getUser();
        activity.type = ActivityType.POST;
        activity.post = post;
        activity.createdAt = post.getCreatedAt();
        return activity;
    }
}
