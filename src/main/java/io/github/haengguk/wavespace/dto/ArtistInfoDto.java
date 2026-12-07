package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistInfoKind;
import io.github.haengguk.wavespace.models.ArtistRelation;
import io.github.haengguk.wavespace.models.ArtistRelationType;
import io.github.haengguk.wavespace.models.DatePrecision;

import java.time.LocalDate;
import java.util.List;

// 아티스트 정보 카드의 위키데이터 값. wikidataId는 틀린 정보를 고칠 수 있는 항목 링크용.
// 멤버·소속 그룹은 대상의 Apple Music 아티스트 ID를 알면 itunesArtistId로 아티스트 화면에 연결
public record ArtistInfoDto(String wikidataId, ArtistInfoKind kind, LocalDate beginDate, DatePrecision beginPrecision,
        String origin, String website, String instagram, String youtubeChannelId, String x,
        List<RelatedArtist> members, int memberTotal, List<RelatedArtist> memberOf, List<String> labels) {

    public record RelatedArtist(String name, Long itunesArtistId) {
    }

    public static ArtistInfoDto of(Artist artist, List<ArtistRelation> relations) {
        List<RelatedArtist> members = related(relations, ArtistRelationType.MEMBER);
        return new ArtistInfoDto(artist.getWikidataId(), artist.getInfoKind(), artist.getBeginDate(),
                artist.getBeginPrecision(), artist.getOriginLabel(), artist.getWebsiteUrl(),
                artist.getInstagramHandle(), artist.getYoutubeChannelId(), artist.getXHandle(), members,
                members.size(), related(relations, ArtistRelationType.MEMBER_OF),
                relations.stream()
                        .filter(relation -> relation.getRelation() == ArtistRelationType.LABEL)
                        .map(ArtistRelation::getName)
                        .toList());
    }

    private static List<RelatedArtist> related(List<ArtistRelation> relations, ArtistRelationType type) {
        return relations.stream()
                .filter(relation -> relation.getRelation() == type)
                .map(relation -> new RelatedArtist(relation.getName(), relation.getItunesArtistId()))
                .toList();
    }
}
