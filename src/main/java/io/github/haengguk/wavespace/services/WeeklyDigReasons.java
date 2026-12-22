package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.LabelRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.ListRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.UserRef;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemRow;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemStateRow;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

// 주간 디깅 항목의 근거 칸 변환. 고를 당시의 값만 저장하고 사람 이름·리스트 제목·취향 일치는 저장하지 않으며 화면에 낼 때 지금 값으로 복원.
// 레이블만 이름을 그대로 저장. 레이블 목록은 다시 모을 때 통째로 바뀌어 나중에 찾지 못할 수 있음
@Component
public class WeeklyDigReasons {

    // 사람은 화면에 먼저 보이는 한 명과 전체 인원만. 별점 칸 하나를 시드 아티스트 별점과 그 사람의 별점이 함께 씀
    // (한 근거에 둘이 같이 있는 경우 없음)
    public ItemRow toItem(int position, Pick pick) {
        DigReasonDto reason = pick.reason();
        UserRef user = reason.users().isEmpty() ? null : reason.users().get(0);
        BigDecimal rating = reason.rating() != null ? reason.rating() : user == null ? null : user.rating();
        // 하위 장르 카드는 이름이 선호 장르와 같아도(K-Pop, J-Pop, OST) 하위 장르로 저장
        String genre = pick.source() == DigSource.SUBGENRE_ARTIST ? null : genreCode(reason.genreLabel());
        return new ItemRow(position, pick.song().songId(), pick.source().name(),
                reason.seedArtist() == null ? null : reason.seedArtist().itunesArtistId(),
                reason.seedKind() == null ? null : reason.seedKind().name(),
                rating == null ? null : (int) RatingScale.toHalf(rating),
                user == null ? null : user.id(),
                reason.totalUserCount() > 0 ? reason.totalUserCount() : null,
                reason.list() == null ? null : reason.list().id(),
                genre,
                genre == null ? subgenreId(reason.genreLabel()) : null,
                reason.label() == null ? null : reason.label().kind(),
                reason.label() == null ? null : reason.label().name());
    }

    // 시드 아티스트가 지워졌으면 시드 종류·별점·레이블도, 사람이 탈퇴했으면 인원·별점도 함께 비움.
    // 소스의 핵심 근거가 빠지면 모든 칸이 빈 근거가 되고 화면은 "이번 주 디깅에 고른 곡"으로 씀
    public DigReasonDto toReason(ItemStateRow row) {
        BigDecimal rating = row.ratingHalf() == null ? null : RatingScale.fromHalf(row.ratingHalf());
        ArtistRef seed = row.seedName() == null ? null : new ArtistRef(row.seedName(), row.seedItunesArtistId());
        DigSeedKind seedKind = seed == null || row.seedKind() == null ? null : DigSeedKind.valueOf(row.seedKind());
        List<UserRef> users = row.viaUsername() == null ? List.of()
                : List.of(new UserRef(row.viaUserId(), row.viaUsername(), rating, row.viaMatchPercent()));
        int userCount = users.isEmpty() || row.viaUserCount() == null ? 0 : row.viaUserCount();
        ListRef list = row.viaListTitle() == null ? null : new ListRef(row.viaListId(), row.viaListTitle());
        LabelRef label = seed == null || row.labelName() == null ? null
                : new LabelRef(row.labelName(), row.labelKind());
        return new DigReasonDto(seed, seedKind, seed == null ? null : rating, users, userCount, list,
                genreLabel(row), label, null);
    }

    private static String genreLabel(ItemStateRow row) {
        if (row.genre() != null) {
            return PreferredGenre.findByCode(row.genre()).map(PreferredGenre::getLabel).orElse(null);
        }
        return row.subgenreId() == null ? null
                : AppleSubgenre.findById(row.subgenreId()).map(AppleSubgenre::getLabel).orElse(null);
    }

    private static Integer subgenreId(String label) {
        return AppleSubgenre.findByLabel(label).map(AppleSubgenre::getId).orElse(null);
    }

    // 근거의 장르는 화면 이름이라 코드로 되돌림. 선호 장르 이름이 아니면 하위 장르 번호로 저장
    private static String genreCode(String label) {
        if (label == null) {
            return null;
        }
        return Arrays.stream(PreferredGenre.values())
                .filter(genre -> genre.getLabel().equals(label))
                .map(PreferredGenre::name)
                .findFirst()
                .orElse(null);
    }
}
