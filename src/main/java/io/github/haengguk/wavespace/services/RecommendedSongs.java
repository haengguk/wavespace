package io.github.haengguk.wavespace.services;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

// 운영자가 직접 고른 'Wavespace 추천 곡'. 아래 한 묶음(6곡)이 하루치이고 다섯 묶음이 5일마다 한 바퀴.
// 묶음마다 한국 곡 2~3곡, 비슷한 분위기는 2곡까지, 가수마다 한 곡. 값은 iTunes trackId이고 운영에 저장된 곡만
final class RecommendedSongs {

    static final int PER_DAY = 6;

    static final List<Long> TRACK_IDS = List.of(
            1242155576L, // EVERYTHING - 검정치마
            1146195714L, // Pink + White - Frank Ocean
            1445152073L, // Instagram - DEAN
            1097861842L, // No Surprises - Radiohead
            157427932L, // Take Five - Dave Brubeck
            1552372535L, // Bike - ADOY

            1450778317L, // TOMBOY - 혁오
            1546390051L, // Good Days - SZA
            1635469851L, // Hype Boy - 뉴진스
            202272624L, // Dreams - Fleetwood Mac
            724466700L, // Teardrop - Massive Attack
            1440894440L, // 13 - LANY

            1613687889L, // 입춘 - 한로로
            1525933492L, // Don't Look Back in Anger - Oasis
            1490544823L, // Square - 백예린
            1254572572L, // See You Again - Tyler, The Creator
            1440763358L, // First Love - 우타다 히카루
            1770274550L, // 사랑으로 - wave to earth

            1585115815L, // Aqua Man - 빈지노
            1440838488L, // The Less I Know the Better - Tame Impala
            1445668114L, // Feeling Good - Nina Simone
            1738889871L, // 좋은 밤 좋은 꿈 - 너드커넥션
            1771719595L, // Redbone - Childish Gambino
            184335660L, // Gravity - John Mayer

            697195462L, // One More Time - Daft Punk
            1350446146L, // Old Town - 세이수미
            1440808985L, // Superstition - Stevie Wonder
            251499791L, // 505 - Arctic Monkeys
            1610108181L, // Love Love Love - 에픽하이
            574050602L // Back In Black - AC/DC
    );

    private RecommendedSongs() {
    }

    // 그날 묶음이 맨 앞. 스토어에서 내려간 곡이 있으면 다음 묶음에서 채우도록 나머지도 이어서 반환
    static List<Long> trackIdsOn(LocalDate date) {
        List<Long> ordered = new ArrayList<>(TRACK_IDS);
        int day = Math.floorMod(date.toEpochDay(), TRACK_IDS.size() / PER_DAY);
        Collections.rotate(ordered, -day * PER_DAY);
        return ordered;
    }
}
