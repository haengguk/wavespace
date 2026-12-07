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

import java.time.LocalDate;
import java.time.LocalDateTime;

// 들은 기록(다이어리 한 줄). 곡과 앨범 중 정확히 하나만 채움(DB의 ck_listens_target)
@Entity
@Getter
@NoArgsConstructor
@Table(name = "listens")
public class Listen {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "song_id")
    private Song song;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "album_id")
    private Album album;

    @Column(name = "listened_on", nullable = false)
    private LocalDate listenedOn;

    @Column(nullable = false)
    private boolean relisten;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    private Listen(User user, Song song, Album album, LocalDate listenedOn, boolean relisten,
            LocalDateTime createdAt) {
        this.user = user;
        this.song = song;
        this.album = album;
        this.listenedOn = listenedOn;
        this.relisten = relisten;
        this.createdAt = createdAt;
    }

    public static Listen ofSong(User user, Song song, LocalDate listenedOn, boolean relisten,
            LocalDateTime createdAt) {
        return new Listen(user, song, null, listenedOn, relisten, createdAt);
    }

    public static Listen ofAlbum(User user, Album album, LocalDate listenedOn, boolean relisten,
            LocalDateTime createdAt) {
        return new Listen(user, null, album, listenedOn, relisten, createdAt);
    }

    public boolean isWrittenBy(Long userId) {
        return user != null && userId != null && user.getId().equals(userId);
    }

    public ReviewTargetType getTargetType() {
        return album != null ? ReviewTargetType.ALBUM : ReviewTargetType.SONG;
    }

    public void update(LocalDate listenedOn, boolean relisten) {
        this.listenedOn = listenedOn;
        this.relisten = relisten;
    }
}
