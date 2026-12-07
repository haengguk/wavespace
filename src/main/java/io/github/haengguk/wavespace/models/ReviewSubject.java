package io.github.haengguk.wavespace.models;

// 리뷰 대상의 표시 정보. 알림·신고·공유 미리보기가 대상 종류별 분기 없이 사용.
// itunesId는 링크용(곡은 트랙 ID, 앨범은 컬렉션 ID, 아티스트는 아티스트 ID), removed는 카탈로그에서 내려간 대상
public record ReviewSubject(
        ReviewSubjectType type,
        Long itunesId,
        String title,
        String artist,
        String imageUrl,
        boolean removed) {

    public static ReviewSubject of(Review review) {
        return switch (review.getSubjectType()) {
            case SONG -> of(review.getSong());
            case ALBUM -> of(review.getAlbum());
            case ARTIST -> of(review.getArtist());
        };
    }

    private static ReviewSubject of(Song song) {
        return new ReviewSubject(ReviewSubjectType.SONG, song.getItunesTrackId(), song.getTitle(), song.getArtist(),
                song.visibleImageUrl(), song.getCatalogStatus() == CatalogStatus.REMOVED);
    }

    private static ReviewSubject of(Album album) {
        return new ReviewSubject(ReviewSubjectType.ALBUM, album.getItunesCollectionId(), album.getTitle(),
                album.getArtist(), album.visibleImageUrl(), album.getCatalogStatus() == CatalogStatus.REMOVED);
    }

    // 위키미디어 사진은 크레딧을 함께 둘 수 있는 아티스트 화면에서만 쓰므로 이미지 없음
    private static ReviewSubject of(Artist artist) {
        return new ReviewSubject(ReviewSubjectType.ARTIST, artist.getItunesArtistId(), artist.getName(),
                artist.getName(), null, false);
    }
}
