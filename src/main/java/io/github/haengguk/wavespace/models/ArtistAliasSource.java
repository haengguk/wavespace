package io.github.haengguk.wavespace.models;

// 같은 정규화 값이 여러 출처에서 오면 앞선 출처를 남김
public enum ArtistAliasSource {
    MANUAL,
    ITUNES,
    WIKIDATA_LABEL,
    WIKIDATA_ALIAS
}
