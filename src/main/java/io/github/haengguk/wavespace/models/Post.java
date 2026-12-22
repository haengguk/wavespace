package io.github.haengguk.wavespace.models;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@Entity
@Table(name = "posts")
public class Post {

    public static final int MAX_NOTICES = 3;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    @Column(columnDefinition = "TEXT")
    private String content;

    private LocalDateTime createdAt = LocalDateTime.now();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "song_id")
    private Song song;

    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private int likeCount = 0;

    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private int commentCount = 0;

    private LocalDateTime deletedAt;

    // 공지로 올린 시각. 공지가 아니면 null
    @Setter(AccessLevel.NONE)
    private LocalDateTime noticeAt;

    public void markDeleted() {
        this.deletedAt = LocalDateTime.now();
    }

    public boolean isWrittenBy(Long userId) {
        return user != null && userId != null && user.getId().equals(userId);
    }

    public void update(String title, String content) {
        this.title = title;
        this.content = content;
    }

    public boolean isNotice() {
        return noticeAt != null;
    }

    // 이미 공지인 글은 처음 올린 시각 유지
    public void changeNotice(boolean notice) {
        if (!notice) {
            noticeAt = null;
        } else if (noticeAt == null) {
            noticeAt = LocalDateTime.now();
        }
    }

    public void increaseLikeCount() {
        likeCount++;
    }

    public void decreaseLikeCount() {
        likeCount = Math.max(0, likeCount - 1);
    }

    public void increaseCommentCount() {
        commentCount++;
    }

    public void decreaseCommentCount() {
        commentCount = Math.max(0, commentCount - 1);
    }
}
