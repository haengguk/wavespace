package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ArtistAliasSource;

// 공연 매칭용 별칭. musicbrainzId는 같은 가수의 iTunes 아티스트 여럿을 한 명으로 보기 위한 값
public record MatchableAlias(Long artistId, String musicbrainzId, String alias, String normalized,
        ArtistAliasSource source) {
}
