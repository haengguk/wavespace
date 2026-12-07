package io.github.haengguk.wavespace.services.setlist;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

// setlist.fm JSON 응답 중 화면에 쓰는 값만. 세트 목록은 sets.set[]로 감싸 옴(2026-12-02 실측)
public final class SetlistFmResponse {

    private SetlistFmResponse() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Page(int total, int page, int itemsPerPage, List<Setlist> setlist) {

        public Page {
            setlist = setlist == null ? List.of() : List.copyOf(setlist);
        }

        // 결과가 없거나 없는 페이지면 404로 와서 빈 페이지로 바꿈
        static Page empty(int page) {
            return new Page(0, page, 0, List.of());
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Setlist(String id, String eventDate, Artist artist, Venue venue, Tour tour, Sets sets, String info,
            String url) {

        public List<SongSet> songSets() {
            return sets == null || sets.set() == null ? List.of() : sets.set();
        }

        public int songCount() {
            return songSets().stream().mapToInt(set -> set.songs().size()).sum();
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Artist(String mbid, String name, String url) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Venue(String name, City city) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record City(String name, Country country) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Country(String code, String name) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Tour(String name) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Sets(List<SongSet> set) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SongSet(String name, Integer encore, List<Song> song) {

        public List<Song> songs() {
            return song == null ? List.of() : song;
        }
    }

    // tape는 녹음 재생, cover는 원곡 아티스트, with는 함께한 아티스트
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Song(String name, String info, Boolean tape, Artist cover, @JsonProperty("with") Artist guest) {
    }
}
