package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReviewSubjectType;

// 발매 연도를 모르는 대상과 아티스트는 releaseYear가 null. 아티스트는 title이 이름이고 artist·imageUrl이 null.
// artistImage는 아티스트 순위의 사진(Fanart.tv 또는 위키미디어), 곡·앨범은 null
// album·itunesCollectionId는 곡이 실린 앨범이고 앨범·아티스트 순위에서는 null.
// genre는 장르 조건과 같은 이름(묶이지 않는 장르는 iTunes 이름). 아티스트는 등록된 곡에서 가장 많은 장르, 모르면 null
// itunesId는 곡은 트랙 ID, 앨범은 컬렉션 ID, 아티스트는 아티스트 ID. averageRating은 반올림 전 평균을 소수 첫째 자리로 표시한 값
// '이번 주' 정렬이면 averageRating과 ratingCount 모두 그 기간 리뷰만의 값
public record RankingItemResponseDto(
        int rank,
        ReviewSubjectType type,
        Long itunesId,
        String title,
        String artist,
        String imageUrl,
        String album,
        Long itunesCollectionId,
        String genre,
        Integer releaseYear,
        double averageRating,
        int ratingCount,
        ArtistImageDto artistImage) {
}
