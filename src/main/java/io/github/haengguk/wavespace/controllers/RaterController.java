package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.RaterResponseDto;
import io.github.haengguk.wavespace.dto.RatingOnlyRatersResponseDto;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.RaterService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

// 곡·앨범·아티스트를 평가한 사람 조회. 주소와 번호는 각 대상의 리뷰 조회와 같음
@RestController
@RequestMapping("/api")
public class RaterController {

    private static final String PAGE_SIZE = "" + RaterService.DEFAULT_PAGE_SIZE;

    private final RaterService raterService;

    public RaterController(RaterService raterService) {
        this.raterService = raterService;
    }

    @GetMapping("/songs/{id}/raters/rating-only")
    public RatingOnlyRatersResponseDto getSongRatingOnly(
            @PathVariable("id") Long songId,
            @RequestParam(value = "rating", required = false) BigDecimal rating,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return raterService.getRatingOnly(ReviewSubjectType.SONG, songId, rating, page, size, viewerId(authUser));
    }

    @GetMapping("/albums/{itunesCollectionId}/raters/rating-only")
    public RatingOnlyRatersResponseDto getAlbumRatingOnly(
            @PathVariable("itunesCollectionId") Long itunesCollectionId,
            @RequestParam(value = "rating", required = false) BigDecimal rating,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return raterService.getRatingOnly(ReviewSubjectType.ALBUM, itunesCollectionId, rating, page, size,
                viewerId(authUser));
    }

    @GetMapping("/artists/{artistName}/raters/rating-only")
    public RatingOnlyRatersResponseDto getArtistRatingOnly(
            @PathVariable("artistName") String artistName,
            @RequestParam("artistId") Long artistId,
            @RequestParam(value = "rating", required = false) BigDecimal rating,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return raterService.getRatingOnly(ReviewSubjectType.ARTIST, artistId, rating, page, size, viewerId(authUser));
    }

    @GetMapping("/songs/{id}/raters/followed")
    public List<RaterResponseDto> getSongFollowed(
            @PathVariable("id") Long songId,
            @AuthenticationPrincipal AuthUser authUser) {
        return raterService.getFollowed(ReviewSubjectType.SONG, songId, viewerId(authUser));
    }

    @GetMapping("/albums/{itunesCollectionId}/raters/followed")
    public List<RaterResponseDto> getAlbumFollowed(
            @PathVariable("itunesCollectionId") Long itunesCollectionId,
            @AuthenticationPrincipal AuthUser authUser) {
        return raterService.getFollowed(ReviewSubjectType.ALBUM, itunesCollectionId, viewerId(authUser));
    }

    private static Long viewerId(AuthUser authUser) {
        return authUser == null ? null : authUser.id();
    }
}
