package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistSearchResponseDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

// 저장된 별칭과 이름이 정확히 같은 아티스트 찾기. iTunes 검색 응답에는 영어 이름만 와서 '아이유'로 IU를 알아볼 수 없음
@Service
public class ArtistSearchService {

    // iTunes가 함께 낸 곡의 명의를 잇는 방식("A, B & C")
    private static final Pattern MEMBER_SEPARATOR = Pattern.compile("[,&]");

    private final ArtistAliasRepository artistAliasRepository;

    public ArtistSearchService(ArtistAliasRepository artistAliasRepository) {
        this.artistAliasRepository = artistAliasRepository;
    }

    // 결과는 없거나 하나. 대표 이름이 같은 아티스트가 먼저이고, 없을 때만 별명·본명(WIKIDATA_ALIAS)으로 찾음.
    // '박진영'이 대표 이름인 가수와 본명인 가수가 함께 있으면 앞쪽
    @Transactional(readOnly = true)
    public List<ArtistSearchResponseDto> findByExactName(String query) {
        String normalized = ArtistNames.normalize(query);
        if (normalized.isEmpty() || normalized.length() > ArtistAlias.MAX_LENGTH) {
            return List.of();
        }
        List<ArtistAlias> matches = artistAliasRepository.findByNormalizedWithArtist(normalized).stream()
                .filter(alias -> !namesOneMember(alias))
                .toList();
        List<ArtistAlias> primary = matches.stream()
                .filter(alias -> alias.getSource() != ArtistAliasSource.WIKIDATA_ALIAS)
                .toList();
        return onlyArtist(primary.isEmpty() ? matches : primary)
                .map(artist -> new ArtistSearchResponseDto(artist.getName(), artist.getItunesArtistId()))
                .stream().toList();
    }

    // "Lady Gaga & Bruno Mars"에 붙은 '레이디 가가'처럼 합작 명의에 한 사람의 위키데이터 이름이 연결된 경우.
    // 그때는 다른 별칭에 그 사람의 이름("Lady Gaga")이 그대로 있음. "Tyler, The Creator"는 해당 없음
    private boolean namesOneMember(ArtistAlias match) {
        if (match.getSource() == ArtistAliasSource.ITUNES || match.getSource() == ArtistAliasSource.MANUAL) {
            return false;
        }
        List<String> members = MEMBER_SEPARATOR.splitAsStream(match.getArtist().getName())
                .map(ArtistNames::normalize)
                .filter(member -> !member.isEmpty())
                .toList();
        return members.size() > 1
                && artistAliasRepository.findByArtistId(match.getArtist().getId()).stream()
                        .anyMatch(alias -> members.contains(alias.getNormalized()));
    }

    // 주인이 여럿이면 동명이인이라 고르지 않음. 모두 같은 MBID면 iTunes 페이지만 여러 개인 한 사람
    private static Optional<Artist> onlyArtist(List<ArtistAlias> matches) {
        List<Artist> artists = matches.stream().map(ArtistAlias::getArtist).toList();
        if (artists.size() > 1) {
            String mbid = artists.get(0).getMusicbrainzId();
            if (mbid == null || !artists.stream().allMatch(artist -> mbid.equals(artist.getMusicbrainzId()))) {
                return Optional.empty();
            }
        }
        return artists.stream().findFirst();
    }
}
