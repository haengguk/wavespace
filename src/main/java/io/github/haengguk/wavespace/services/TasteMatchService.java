package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.TasteMatchResponseDto;
import io.github.haengguk.wavespace.dto.TasteMatchResponseDto.ArtistRef;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository.PairStats;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository.SharedArtistRow;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

// 두 사용자의 취향 일치. 프로필을 열 때마다 그 시점의 리뷰로 계산
@Service
@Transactional(readOnly = true)
public class TasteMatchService {

    static final int SHARED_FAVORITES = 3;
    private static final BigDecimal TWO = BigDecimal.valueOf(2);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final TasteMatchRepository tasteMatchRepository;
    private final UserRepository userRepository;
    private final ArtistRepository artistRepository;
    private final ArtistMediaResolver artistMedia;
    private final TasteProperties properties;

    public TasteMatchService(TasteMatchRepository tasteMatchRepository, UserRepository userRepository,
            ArtistRepository artistRepository, ArtistMediaResolver artistMedia, TasteProperties properties) {
        this.tasteMatchRepository = tasteMatchRepository;
        this.userRepository = userRepository;
        this.artistRepository = artistRepository;
        this.artistMedia = artistMedia;
        this.properties = properties;
    }

    public TasteMatchResponseDto getMatch(Long viewerId, Long targetId) {
        // 공개 프로필과 같게 탈퇴했거나 없는 사용자는 구분 없이 404
        User target = userRepository.findById(targetId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        int minOverlap = properties.minOverlap();
        if (targetId.equals(viewerId) || target.isOperator()) {
            return TasteMatchResponseDto.none(minOverlap);
        }

        PairStats stats = tasteMatchRepository.findPairStats(viewerId, targetId);
        if (stats.overlapCount() == 0) {
            return TasteMatchResponseDto.none(minOverlap);
        }
        if (stats.overlapCount() < minOverlap) {
            return TasteMatchResponseDto.notEnough(stats.overlapCount(), minOverlap);
        }
        List<ArtistRef> favorites = withImages(tasteMatchRepository.findSharedFavorites(viewerId, targetId,
                RatingScale.toHalf(properties.favoriteMinRating()), SHARED_FAVORITES));
        return TasteMatchResponseDto.ready(matchPercent(stats.gapHalf()), stats.overlapCount(),
                stars(stats.gapHalf()), minOverlap, favorites);
    }

    // 곡만 평가돼 아티스트 행이 아직 없는 아티스트는 사진 없이
    private List<ArtistRef> withImages(List<SharedArtistRow> rows) {
        Map<Long, Artist> artists = artistRepository
                .findByItunesArtistIdIn(rows.stream().map(SharedArtistRow::itunesArtistId).toList()).stream()
                .collect(Collectors.toMap(Artist::getItunesArtistId, Function.identity()));
        return rows.stream()
                .map(row -> new ArtistRef(row.name(), row.itunesArtistId(),
                        artistMedia.image(artists.get(row.itunesArtistId()))))
                .toList();
    }

    // 별점 차 평균(반 단위) → 취향 일치 %. 0점 차는 100%, zero-match-gap 이상은 0%.
    // x.5 경계의 반올림이 이진 소수 오차로 흔들리지 않도록 double 대신 BigDecimal 사용
    public int matchPercent(BigDecimal gapHalf) {
        BigDecimal zeroGapHalf = properties.zeroMatchGap().multiply(TWO);
        BigDecimal lost = gapHalf.multiply(HUNDRED).divide(zeroGapHalf, 6, RoundingMode.HALF_UP);
        return HUNDRED.subtract(lost).max(BigDecimal.ZERO).setScale(0, RoundingMode.HALF_UP).intValueExact();
    }

    // 이웃을 줄 세울 때만 쓰고 화면에는 내지 않음. 예: 80% · 8팀 → 80 × 8 / 13 = 49.23
    public BigDecimal rankScore(int matchPercent, int overlapCount) {
        return BigDecimal.valueOf((long) matchPercent * overlapCount)
                .divide(BigDecimal.valueOf(overlapCount + properties.rankPrior()), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal stars(BigDecimal gapHalf) {
        return gapHalf.divide(TWO, 2, RoundingMode.HALF_UP);
    }
}
