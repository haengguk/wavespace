package io.github.haengguk.wavespace.models;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ReviewSubjectTests {

    @Test
    void 곡_리뷰는_곡_제목과_트랙_ID와_표지를_대상으로_쓴다() {
        Song song = new Song();
        song.setTitle("Karma Police");
        song.setArtist("Radiohead");
        song.setItunesTrackId(1097862870L);
        song.setImageUrl("https://example.com/song.jpg");
        Review review = new Review();
        review.setSong(song);

        assertThat(review.getSubjectType()).isEqualTo(ReviewSubjectType.SONG);
        assertThat(ReviewSubject.of(review)).isEqualTo(new ReviewSubject(ReviewSubjectType.SONG, 1097862870L,
                "Karma Police", "Radiohead", "https://example.com/song.jpg", false));
    }

    @Test
    void 앨범_리뷰는_앨범_제목과_컬렉션_ID와_표지를_대상으로_쓴다() {
        Album album = new Album();
        album.setTitle("OK Computer");
        album.setArtist("Radiohead");
        album.setItunesCollectionId(1097861387L);
        album.setImageUrl("https://example.com/album.jpg");
        Review review = new Review();
        review.setAlbum(album);

        assertThat(review.getSubjectType()).isEqualTo(ReviewSubjectType.ALBUM);
        assertThat(ReviewSubject.of(review)).isEqualTo(new ReviewSubject(ReviewSubjectType.ALBUM, 1097861387L,
                "OK Computer", "Radiohead", "https://example.com/album.jpg", false));
    }

    @Test
    void 아티스트_리뷰는_아티스트_이름과_아티스트_ID를_대상으로_쓰고_이미지는_없다() {
        Artist artist = new Artist(909253L, "Radiohead");
        artist.applyFoundImage("Q44190", "Radiohead.jpg", "작가", "CC BY-SA 4.0",
                "https://creativecommons.org/licenses/by-sa/4.0", null);
        Review review = new Review();
        review.setArtist(artist);

        assertThat(review.getSubjectType()).isEqualTo(ReviewSubjectType.ARTIST);
        assertThat(ReviewSubject.of(review)).isEqualTo(new ReviewSubject(ReviewSubjectType.ARTIST, 909253L,
                "Radiohead", "Radiohead", null, false));
    }

    @Test
    void 내려간_대상은_removed이고_스토어에_없는_대상은_표지를_숨긴다() {
        Song removed = new Song();
        removed.setTitle("내려간 곡");
        removed.setImageUrl("https://example.com/removed.jpg");
        removed.setCatalogStatus(CatalogStatus.REMOVED);
        Review removedReview = new Review();
        removedReview.setSong(removed);

        Album unavailable = new Album();
        unavailable.setTitle("판매 중지 앨범");
        unavailable.setImageUrl("https://example.com/unavailable.jpg");
        unavailable.setCatalogStatus(CatalogStatus.UNAVAILABLE);
        Review unavailableReview = new Review();
        unavailableReview.setAlbum(unavailable);

        ReviewSubject removedSubject = ReviewSubject.of(removedReview);
        assertThat(removedSubject.removed()).isTrue();
        assertThat(removedSubject.imageUrl()).isNull();
        ReviewSubject unavailableSubject = ReviewSubject.of(unavailableReview);
        assertThat(unavailableSubject.removed()).isFalse();
        assertThat(unavailableSubject.imageUrl()).isNull();
        assertThat(unavailableSubject.title()).isEqualTo("판매 중지 앨범");
    }
}
