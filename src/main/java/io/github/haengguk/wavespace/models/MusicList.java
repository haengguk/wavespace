package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

// java.util.List와 이름이 겹치지 않도록 클래스는 MusicList, 테이블은 lists
@Entity
@Getter
@NoArgsConstructor
@Table(name = "lists")
public class MusicList {

    public static final int MAX_ITEMS = 100;
    public static final int MAX_PINNED = 3;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(length = 1000)
    private String description;

    @Column(nullable = false)
    private boolean ranked;

    @Column(name = "is_private", nullable = false)
    private boolean isPrivate;

    @Column(name = "pinned_at")
    private LocalDateTime pinnedAt;

    @Column(name = "banner_key", length = 255)
    private String bannerKey;

    @Column(name = "item_count", nullable = false)
    private int itemCount = 0;

    @Column(name = "like_count", nullable = false)
    private int likeCount = 0;

    @Column(name = "comment_count", nullable = false)
    private int commentCount = 0;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = createdAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    public MusicList(User user, String title, String description, boolean ranked) {
        this(user, title, description, ranked, false);
    }

    public MusicList(User user, String title, String description, boolean ranked, boolean isPrivate) {
        this.user = user;
        this.title = title;
        this.description = description;
        this.ranked = ranked;
        this.isPrivate = isPrivate;
    }

    public boolean isWrittenBy(Long userId) {
        return user != null && userId != null && user.getId().equals(userId);
    }

    // 빈 리스트와 비공개 리스트는 작성자에게만 공개
    public boolean isVisibleTo(Long viewerId) {
        return (itemCount > 0 && !isPrivate) || isWrittenBy(viewerId);
    }

    public boolean isPinned() {
        return pinnedAt != null;
    }

    public void edit(String title, String description, boolean ranked, boolean isPrivate) {
        this.title = title;
        this.description = description;
        this.ranked = ranked;
        this.isPrivate = isPrivate;
        touch();
    }

    // 이미 고정된 리스트는 처음 고정한 시각 유지
    public void changePinned(boolean pinned) {
        if (!pinned) {
            pinnedAt = null;
        } else if (pinnedAt == null) {
            pinnedAt = LocalDateTime.now();
        }
    }

    public void touch() {
        this.updatedAt = LocalDateTime.now();
    }

    public String replaceBannerKey(String bannerKey) {
        String previous = this.bannerKey;
        this.bannerKey = bannerKey;
        touch();
        return previous;
    }

    public void changeItemCount(int itemCount) {
        this.itemCount = itemCount;
        touch();
    }

    public void markDeleted() {
        this.deletedAt = LocalDateTime.now();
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
