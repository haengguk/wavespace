package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.dto.MatchableAlias;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

// 정규화한 별칭 → 그 별칭을 가진 아티스트들. 매칭 한 번에 한 번만 만듦
public final class ArtistAliasIndex {

    private final Map<String, List<MatchableAlias>> byNormalized = new HashMap<>();
    private final int maxLength;

    public ArtistAliasIndex(Collection<MatchableAlias> aliases) {
        int longest = 0;
        for (MatchableAlias alias : aliases) {
            if (alias.normalized() == null || alias.normalized().isEmpty()) {
                continue;
            }
            byNormalized.computeIfAbsent(alias.normalized(), key -> new ArrayList<>()).add(alias);
            longest = Math.max(longest, alias.normalized().length());
        }
        this.maxLength = longest;
    }

    public List<MatchableAlias> find(String normalized) {
        return byNormalized.getOrDefault(normalized, List.of());
    }

    public int maxLength() {
        return maxLength;
    }

    // 별칭 주인이 한 명이거나, 여럿이어도 모두 같은 MBID(같은 가수의 iTunes 아티스트 페이지 여러 개)면 모호하지 않음
    public boolean unambiguous(String normalized) {
        List<MatchableAlias> owners = find(normalized);
        if (owners.isEmpty()) {
            return false;
        }
        long artists = owners.stream().map(MatchableAlias::artistId).distinct().count();
        if (artists == 1) {
            return true;
        }
        String mbid = owners.get(0).musicbrainzId();
        return mbid != null && owners.stream().allMatch(owner -> Objects.equals(mbid, owner.musicbrainzId()));
    }
}
