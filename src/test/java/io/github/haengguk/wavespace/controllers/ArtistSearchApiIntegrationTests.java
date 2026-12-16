package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.LocalDateTime;
import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ArtistSearchApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistAliasRepository artistAliasRepository;

    // 다른 테스트가 남긴 아티스트와 이름이 겹치지 않게
    private final long run = SEQUENCE.incrementAndGet();

    @Test
    void 한글_별칭으로_영어_이름의_아티스트를_찾고_띄어쓰기와_기호는_무시한다() throws Exception {
        Artist artist = artist("Radiohead " + run);
        alias(artist, "라디오 헤드 " + run, ArtistAliasSource.WIKIDATA_LABEL);

        search("라디오헤드" + run)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Radiohead " + run))
                .andExpect(jsonPath("$[0].itunesArtistId").value(artist.getItunesArtistId()));
        search(" 라디오-헤드 " + run + "!").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void 이름의_일부만_같거나_빈_검색어면_빈_목록이다() throws Exception {
        alias(artist("IU " + run), "아이유" + run, ArtistAliasSource.WIKIDATA_LABEL);

        search("아이유").andExpect(jsonPath("$.length()").value(0));
        search("아이유" + run + "밤편지").andExpect(jsonPath("$.length()").value(0));
        search(" !? ").andExpect(jsonPath("$.length()").value(0));
        search("가".repeat(ArtistAlias.MAX_LENGTH + 1)).andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/artists/search")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void 합작_명의에_붙은_한_사람의_이름으로는_찾지_않는다() throws Exception {
        Artist collaboration = artist("Lady Gaga" + run + " & Bruno Mars");
        alias(collaboration, "Lady GAGA" + run, ArtistAliasSource.WIKIDATA_ALIAS);
        alias(collaboration, "레이디 가가" + run, ArtistAliasSource.WIKIDATA_LABEL);

        search("레이디 가가" + run).andExpect(jsonPath("$.length()").value(0));
        search("Lady Gaga" + run + " & Bruno Mars").andExpect(jsonPath("$.length()").value(1));

        Artist solo = artist("Lady Gaga" + run);
        alias(solo, "레이디 가가" + run, ArtistAliasSource.WIKIDATA_LABEL);
        search("레이디 가가" + run)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].itunesArtistId").value(solo.getItunesArtistId()));
    }

    @Test
    void 이름에_쉼표가_든_한_명의_아티스트는_찾는다() throws Exception {
        Artist artist = artist("Tyler, The Creator " + run);
        alias(artist, "Tyler Okonma" + run, ArtistAliasSource.WIKIDATA_ALIAS);
        alias(artist, "타일러 더 크리에이터" + run, ArtistAliasSource.WIKIDATA_LABEL);

        search("타일러 더 크리에이터" + run)
                .andExpect(jsonPath("$[0].itunesArtistId").value(artist.getItunesArtistId()));
    }

    @Test
    void 대표_이름이_같은_아티스트가_별명이나_본명이_같은_아티스트보다_먼저다() throws Exception {
        alias(artist("JINYOUNG " + run), "박진영" + run, ArtistAliasSource.WIKIDATA_ALIAS);
        Artist primary = artist("J.Y. Park " + run);
        alias(primary, "박진영" + run, ArtistAliasSource.WIKIDATA_LABEL);

        search("박진영" + run)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].itunesArtistId").value(primary.getItunesArtistId()));
    }

    @Test
    void 동명이인이면_고르지_않고_같은_사람의_페이지가_여럿이면_하나만_돌려준다() throws Exception {
        Artist first = artist("Crush A " + run);
        Artist second = artist("Crush B " + run);
        alias(first, "크러쉬" + run, ArtistAliasSource.WIKIDATA_LABEL);
        alias(second, "크러쉬" + run, ArtistAliasSource.WIKIDATA_LABEL);
        search("크러쉬" + run).andExpect(jsonPath("$.length()").value(0));

        String mbid = String.format("00000000-0000-0000-0000-%012d", run % 1_000_000_000_000L);
        for (Artist artist : new Artist[]{first, second}) {
            artist.recordMusicbrainzId(mbid, MbidSource.WIKIDATA, LocalDateTime.of(2026, 12, 1, 0, 0));
            artistRepository.saveAndFlush(artist);
        }
        search("크러쉬" + run)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].itunesArtistId").value(first.getItunesArtistId()));
    }

    private ResultActions search(String query) throws Exception {
        return mockMvc.perform(get("/api/artists/search").param("q", query)).andExpect(status().isOk());
    }

    private Artist artist(String name) {
        Artist artist = artistRepository.saveAndFlush(new Artist(SEQUENCE.incrementAndGet(), name));
        alias(artist, name, ArtistAliasSource.ITUNES);
        return artist;
    }

    private void alias(Artist artist, String alias, ArtistAliasSource source) {
        artistAliasRepository.saveAndFlush(new ArtistAlias(artist, alias, ArtistNames.normalize(alias), source));
    }
}
