package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.DueCandidate;

// 곡 풀 확장이 대표곡을 모을 대상. 이미 등록된 아티스트면 artistId, 아직이면 candidate가 있음
record ExpandTarget(long itunesArtistId, boolean domestic, Long artistId, DueCandidate candidate) {

    static ExpandTarget of(DueCandidate candidate) {
        return new ExpandTarget(candidate.itunesArtistId(), candidate.domestic(), null, candidate);
    }
}
