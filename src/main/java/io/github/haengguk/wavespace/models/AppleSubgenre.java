package io.github.haengguk.wavespace.models;

import lombok.Getter;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static io.github.haengguk.wavespace.models.PreferredGenre.ALTERNATIVE;
import static io.github.haengguk.wavespace.models.PreferredGenre.CLASSICAL;
import static io.github.haengguk.wavespace.models.PreferredGenre.ELECTRONIC;
import static io.github.haengguk.wavespace.models.PreferredGenre.FOLK;
import static io.github.haengguk.wavespace.models.PreferredGenre.HIPHOP;
import static io.github.haengguk.wavespace.models.PreferredGenre.JAZZ;
import static io.github.haengguk.wavespace.models.PreferredGenre.JPOP;
import static io.github.haengguk.wavespace.models.PreferredGenre.KPOP;
import static io.github.haengguk.wavespace.models.PreferredGenre.POP;
import static io.github.haengguk.wavespace.models.PreferredGenre.RNB;
import static io.github.haengguk.wavespace.models.PreferredGenre.ROCK;
import static io.github.haengguk.wavespace.models.PreferredGenre.SOUNDTRACK;

// 디깅에 쓰는 Apple 하위 장르. 목록은 Apple 장르표(ws/genres?id=34)에서 선호 장르에 이어지는 것과 트로트·국악이고,
// J-Pop을 뺀 해외 지역 장르, 운동·웨딩 같은 용도별 장르, 인기곡 피드가 비어 있는 장르는 뺌(2026-12-16 확인).
// 값은 장르 ID, 선호 장르(없으면 null), 기본 스토어 이름, 한국 스토어 이름, 화면 이름(한국 스토어 이름과 다를 때만).
// 화면 이름은 프론트의 장르 이름표(genreLabel.js)와 같은 표기
@Getter
public enum AppleSubgenre {
    K_POP(51, KPOP, "K-Pop", "K-Pop"),
    ADULT_CONTEMPORARY(1131, POP, "Adult Contemporary", "어덜트 컨템포러리", "어덜트 컨템퍼러리"),
    BRITPOP(1132, POP, "Britpop", "브릿팝"),
    POP_ROCK(1133, POP, "Pop/Rock", "팝/록"),
    SOFT_ROCK(1134, POP, "Soft Rock", "소프트 록"),
    TEEN_POP(1135, POP, "Teen Pop", "틴 팝"),
    OLDIES(1293, POP, "Oldies", "추억의 명곡", "올디스"),
    ALTERNATIVE_RAP(1068, HIPHOP, "Alternative Rap", "얼터너티브 랩"),
    DIRTY_SOUTH(1069, HIPHOP, "Dirty South", "더티 사우스"),
    EAST_COAST_RAP(1070, HIPHOP, "East Coast Rap", "이스트 코스트 랩"),
    GANGSTA_RAP(1071, HIPHOP, "Gangsta Rap", "갱스터 랩"),
    HARDCORE_RAP(1072, HIPHOP, "Hardcore Rap", "하드코어 랩"),
    HIP_HOP(1073, HIPHOP, "Hip-Hop", "힙합"),
    LATIN_RAP(1074, HIPHOP, "Latin Rap", "라틴 랩"),
    OLD_SCHOOL_RAP(1075, HIPHOP, "Old School Rap", "올드스쿨 랩"),
    RAP(1076, HIPHOP, "Rap", "랩"),
    UNDERGROUND_RAP(1077, HIPHOP, "Underground Rap", "언더그라운드 랩"),
    WEST_COAST_RAP(1078, HIPHOP, "West Coast Rap", "웨스트 코스트 랩"),
    KOREAN_HIP_HOP(1242, HIPHOP, "Korean Hip-Hop", "한국 힙합"),
    UK_HIP_HOP(100016, HIPHOP, "UK Hip-Hop", "영국 힙합"),
    CONTEMPORARY_R_AND_B(1136, RNB, "Contemporary R&B", "컨템포러리 R&B", "컨템퍼러리 R&B"),
    DISCO(1137, RNB, "Disco", "디스코"),
    DOO_WOP(1138, RNB, "Doo Wop", "두왑"),
    FUNK(1139, RNB, "Funk", "펑크", "펑크(Funk)"),
    MOTOWN(1140, RNB, "Motown", "모타운 사운드", "모타운"),
    NEO_SOUL(1141, RNB, "Neo-Soul", "네오소울"),
    SOUL(1143, RNB, "Soul", "소울"),
    ADULT_ALTERNATIVE(1144, ROCK, "Adult Alternative", "어덜트 얼터너티브"),
    AMERICAN_TRAD_ROCK(1145, ROCK, "American Trad Rock", "미국 전통 록"),
    ARENA_ROCK(1146, ROCK, "Arena Rock", "공연장 록", "아레나 록"),
    BLUES_ROCK(1147, ROCK, "Blues-Rock", "블루스 록"),
    BRITISH_INVASION(1148, ROCK, "British Invasion", "브리티시 인베이젼", "브리티시 인베이전"),
    DEATH_METAL_BLACK_METAL(1149, ROCK, "Death Metal/Black Metal", "데스 메탈/블랙 메탈"),
    GLAM_ROCK(1150, ROCK, "Glam Rock", "글램 록"),
    HAIR_METAL(1151, ROCK, "Hair Metal", "헤어 메탈"),
    HARD_ROCK(1152, ROCK, "Hard Rock", "하드록", "하드 록"),
    METAL(1153, ROCK, "Metal", "메탈"),
    JAM_BANDS(1154, ROCK, "Jam Bands", "잼 밴드"),
    PROG_ROCK_ART_ROCK(1155, ROCK, "Prog-Rock/Art Rock", "프로그레시브 록/아트 록", "프로그레시브 록"),
    PSYCHEDELIC(1156, ROCK, "Psychedelic", "사이키델릭"),
    ROCK_AND_ROLL(1157, ROCK, "Rock & Roll", "로큰롤"),
    ROCKABILLY(1158, ROCK, "Rockabilly", "로커빌리"),
    ROOTS_ROCK(1159, ROCK, "Roots Rock", "루트 록", "루츠 록"),
    SOUTHERN_ROCK(1161, ROCK, "Southern Rock", "서던 록"),
    SURF(1162, ROCK, "Surf", "서프", "서프 록"),
    TEX_MEX(1163, ROCK, "Tex-Mex", "텍스 멕스"),
    KOREAN_ROCK(1249, ROCK, "Korean Rock", "한국 록"),
    COLLEGE_ROCK(1001, ALTERNATIVE, "College Rock", "컬리지 록"),
    GOTH_ROCK(1002, ALTERNATIVE, "Goth Rock", "고스 록"),
    GRUNGE(1003, ALTERNATIVE, "Grunge", "그런지"),
    INDIE_ROCK(1004, ALTERNATIVE, "Indie Rock", "인디 록"),
    NEW_WAVE(1005, ALTERNATIVE, "New Wave", "뉴 웨이브", "뉴웨이브"),
    PUNK(1006, ALTERNATIVE, "Punk", "펑크", "펑크 록"),
    KOREAN_INDIE(1231, ALTERNATIVE, "Korean Indie", "한국 인디"),
    EMO(100018, ALTERNATIVE, "EMO", "EMO"),
    POP_PUNK(100019, ALTERNATIVE, "Pop Punk", "팝 펑크"),
    INDIE_POP(100020, ALTERNATIVE, "Indie Pop", "인디 팝"),
    AMBIENT(1056, ELECTRONIC, "Ambient", "앰비언트"),
    DOWNTEMPO(1057, ELECTRONIC, "Downtempo", "다운템포"),
    ELECTRONICA(1058, ELECTRONIC, "Electronica", "일렉트로니카"),
    IDM_EXPERIMENTAL(1060, ELECTRONIC, "IDM/Experimental", "IDM/실험적", "IDM/익스페리멘털"),
    INDUSTRIAL(1061, ELECTRONIC, "Industrial", "인더스트리얼"),
    DUBSTEP(100014, ELECTRONIC, "Dubstep", "덥스텝"),
    BASS(100015, ELECTRONIC, "Bass", "베이스", "베이스 뮤직"),
    BREAKBEAT(1044, ELECTRONIC, "Breakbeat", "브레이크 비트"),
    GARAGE(1046, ELECTRONIC, "Garage", "가라지"),
    HARDCORE(1047, ELECTRONIC, "Hardcore", "하드코어"),
    HOUSE(1048, ELECTRONIC, "House", "하우스"),
    JUNGLE_DRUM_N_BASS(1049, ELECTRONIC, "Jungle/Drum'n'bass", "정글/드럼 앤 베이스"),
    TECHNO(1050, ELECTRONIC, "Techno", "테크노"),
    TRANCE(1051, ELECTRONIC, "Trance", "트랜스"),
    BIG_BAND(1052, JAZZ, "Big Band", "빅 밴드", "빅밴드"),
    BOP(1053, JAZZ, "Bop", "밥", "비밥"),
    AVANT_GARDE_JAZZ(1106, JAZZ, "Avant-Garde Jazz", "아방가르드 재즈"),
    CONTEMPORARY_JAZZ(1107, JAZZ, "Contemporary Jazz", "컨템포러리 재즈", "컨템퍼러리 재즈"),
    CROSSOVER_JAZZ(1108, JAZZ, "Crossover Jazz", "크로스오버 재즈"),
    DIXIELAND(1109, JAZZ, "Dixieland", "딕시랜드"),
    FUSION(1110, JAZZ, "Fusion", "퓨전"),
    LATIN_JAZZ(1111, JAZZ, "Latin Jazz", "라틴 재즈"),
    MAINSTREAM_JAZZ(1112, JAZZ, "Mainstream Jazz", "메인스트림 재즈"),
    RAGTIME(1113, JAZZ, "Ragtime", "래그타임"),
    SMOOTH_JAZZ(1114, JAZZ, "Smooth Jazz", "스무드 재즈"),
    VOCAL_JAZZ(1175, JAZZ, "Vocal Jazz", "보컬 재즈"),
    HARD_BOP(1207, JAZZ, "Hard Bop", "하드 밥"),
    TRAD_JAZZ(1208, JAZZ, "Trad Jazz", "트래디셔널 재즈", "전통 재즈"),
    COOL_JAZZ(1209, JAZZ, "Cool Jazz", "쿨 재즈"),
    OPERA(9, CLASSICAL, "Opera", "오페라"),
    AVANT_GARDE(1017, CLASSICAL, "Avant-Garde", "아방가르드"),
    BAROQUE_ERA(1018, CLASSICAL, "Baroque Era", "바로크 시대", "바로크"),
    CHAMBER_MUSIC(1019, CLASSICAL, "Chamber Music", "실내악"),
    CHANT(1020, CLASSICAL, "Chant", "성가"),
    CHORAL(1021, CLASSICAL, "Choral", "합창"),
    CLASSICAL_CROSSOVER(1022, CLASSICAL, "Classical Crossover", "클래식 크로스오버"),
    EARLY_MUSIC(1023, CLASSICAL, "Early Music", "고음악"),
    IMPRESSIONIST(1024, CLASSICAL, "Impressionist", "인상파", "인상주의 클래식"),
    MEDIEVAL_ERA(1025, CLASSICAL, "Medieval Era", "중세 시대", "중세 음악"),
    MINIMALISM(1026, CLASSICAL, "Minimalism", "미니멀리즘"),
    MODERN_ERA(1027, CLASSICAL, "Modern Era", "모던 시대", "근대 클래식"),
    ORCHESTRAL(1029, CLASSICAL, "Orchestral", "오케스트라"),
    RENAISSANCE(1030, CLASSICAL, "Renaissance", "르네상스", "르네상스 음악"),
    ROMANTIC_ERA(1031, CLASSICAL, "Romantic Era", "낭만주의 시대", "낭만주의 클래식"),
    HIGH_CLASSICAL(1211, CLASSICAL, "High Classical", "고전주의 클래식"),
    ART_SONG(100001, CLASSICAL, "Art Song", "예술 가곡"),
    BRASS_AND_WOODWINDS(100002, CLASSICAL, "Brass & Woodwinds", "브라스와 목관악기"),
    SOLO_INSTRUMENTAL(100003, CLASSICAL, "Solo Instrumental", "독주곡"),
    CONTEMPORARY_ERA(100004, CLASSICAL, "Contemporary Era", "컨템포러리", "현대 클래식"),
    ORATORIO(100005, CLASSICAL, "Oratorio", "성가극", "오라토리오"),
    CANTATA(100006, CLASSICAL, "Cantata", "칸타타"),
    SACRED(100008, CLASSICAL, "Sacred", "종교 음악"),
    GUITAR(100009, CLASSICAL, "Guitar", "기타", "클래식 기타"),
    PIANO(100010, CLASSICAL, "Piano", "피아노", "클래식 피아노"),
    VIOLIN(100011, CLASSICAL, "Violin", "바이올린"),
    CELLO(100012, CLASSICAL, "Cello", "첼로"),
    PERCUSSION(100013, CLASSICAL, "Percussion", "타악"),
    FOREIGN_CINEMA(1165, SOUNDTRACK, "Foreign Cinema", "외화", "외국 영화 음악"),
    MUSICALS(1166, SOUNDTRACK, "Musicals", "뮤지컬"),
    ORIGINAL_SCORE(1168, SOUNDTRACK, "Original Score", "오리지널 스코어"),
    SOUNDTRACK_ALBUM(1169, SOUNDTRACK, "Soundtrack", "OST"),
    TV_SOUNDTRACK(1172, SOUNDTRACK, "TV Soundtrack", "TV OST"),
    VIDEO_GAME(100032, SOUNDTRACK, "Video Game", "비디오 게임"),
    ALTERNATIVE_COUNTRY(1033, FOLK, "Alternative Country", "얼터너티브 컨트리"),
    AMERICANA(1034, FOLK, "Americana", "아메리카나"),
    BLUEGRASS(1035, FOLK, "Bluegrass", "블루그래스"),
    CONTEMPORARY_BLUEGRASS(1036, FOLK, "Contemporary Bluegrass", "컨템포러리 블루그래스", "컨템퍼러리 블루그래스"),
    CONTEMPORARY_COUNTRY(1037, FOLK, "Contemporary Country", "컨템포러리 컨트리", "컨템퍼러리 컨트리"),
    COUNTRY_GOSPEL(1038, FOLK, "Country Gospel", "컨트리 가스펠"),
    HONKY_TONK(1039, FOLK, "Honky Tonk", "홍키 통크"),
    OUTLAW_COUNTRY(1040, FOLK, "Outlaw Country", "아웃로 컨트리"),
    TRADITIONAL_BLUEGRASS(1041, FOLK, "Traditional Bluegrass", "트래디셔널 블루그래스", "전통 블루그래스"),
    TRADITIONAL_COUNTRY(1042, FOLK, "Traditional Country", "트래디셔널 컨트리", "전통 컨트리"),
    URBAN_COWBOY(1043, FOLK, "Urban Cowboy", "어번 카우보이"),
    COUNTRY_HIP_HOP_RAP(50000130, FOLK, "Country Hip-Hop/Rap", "Country Hip-Hop/Rap", "컨트리 힙합/랩"),
    ALTERNATIVE_FOLK(1062, FOLK, "Alternative Folk", "얼터너티브 포크"),
    CONTEMPORARY_FOLK(1063, FOLK, "Contemporary Folk", "컨템포러리 포크", "컨템퍼러리 포크"),
    CONTEMPORARY_SINGER_SONGWRITER(1064, FOLK, "Contemporary Singer/Songwriter", "컨템포러리 가수/작곡가", "컨템퍼러리 싱어송라이터"),
    FOLK_ROCK(1065, FOLK, "Folk-Rock", "포크 록"),
    NEW_ACOUSTIC(1066, FOLK, "New Acoustic", "뉴 어쿠스틱"),
    TRADITIONAL_FOLK(1067, FOLK, "Traditional Folk", "트래디셔널 포크", "전통 포크"),
    KOREAN_FOLK_POP(1252, FOLK, "Korean Folk-Pop", "한국 포크 팝"),
    SINGER_SONGWRITER(1160, FOLK, "Singer/Songwriter", "싱어송라이터"),
    J_POP(27, JPOP, "J-Pop", "J-Pop"),
    TROT(1261, null, "Trot", "트로트"),
    KOREAN(1243, null, "Korean", "한국 음악", "국악"),
    KOREAN_CLASSICAL(1244, null, "Korean Classical", "한국 전통 음악"),
    KOREAN_TRAD_SONG(1245, null, "Korean Trad Song", "한국 전통 노래", "한국 전통 성악");

    private static final Set<AppleSubgenre> KOREAN_GENRES = EnumSet.of(
            K_POP, KOREAN_HIP_HOP, KOREAN_ROCK, KOREAN_INDIE, KOREAN_FOLK_POP, TROT, KOREAN,
            KOREAN_CLASSICAL, KOREAN_TRAD_SONG);

    // 상위 장르에도 같은 이름이 있어 곡의 장르 이름만으로는 하위 장르로 볼 수 없는 것
    private static final Set<String> TOP_LEVEL_NAMES = Set.of("soundtrack", "ost", "singer/songwriter", "싱어송라이터");

    private static final Set<String> KOREAN_ITUNES_NAMES = KOREAN_GENRES.stream()
            .flatMap(genre -> Stream.of(genre.itunesName, genre.koreanItunesName))
            .map(name -> name.toLowerCase(Locale.ROOT))
            .collect(Collectors.toUnmodifiableSet());

    private static final Map<Integer, AppleSubgenre> BY_ID = Arrays.stream(values())
            .collect(Collectors.toUnmodifiableMap(AppleSubgenre::getId, Function.identity()));

    private static final Map<String, AppleSubgenre> BY_LABEL = Arrays.stream(values())
            .collect(Collectors.toUnmodifiableMap(AppleSubgenre::getLabel, Function.identity()));

    private final int id;
    private final PreferredGenre preferredGenre;
    private final String itunesName;
    private final String koreanItunesName;
    private final String label;

    AppleSubgenre(int id, PreferredGenre preferredGenre, String itunesName, String koreanItunesName) {
        this(id, preferredGenre, itunesName, koreanItunesName, koreanItunesName);
    }

    AppleSubgenre(int id, PreferredGenre preferredGenre, String itunesName, String koreanItunesName, String label) {
        this.id = id;
        this.preferredGenre = preferredGenre;
        this.itunesName = itunesName;
        this.koreanItunesName = koreanItunesName;
        this.label = label;
    }

    public static Optional<AppleSubgenre> findById(int id) {
        return Optional.ofNullable(BY_ID.get(id));
    }

    // 근거에 쓴 화면 이름으로. 화면 이름은 서로 겹치지 않음
    public static Optional<AppleSubgenre> findByLabel(String label) {
        return label == null ? Optional.empty() : Optional.ofNullable(BY_LABEL.get(label));
    }

    // 곡의 장르 이름이 하위 장르 하나로 정해질 때만. 한국 스토어의 "펑크"는 Funk와 Punk 둘 다라 빈 값
    public static Optional<AppleSubgenre> findByItunesName(String genre) {
        if (genre == null || TOP_LEVEL_NAMES.contains(genre.toLowerCase(Locale.ROOT))) {
            return Optional.empty();
        }
        AppleSubgenre found = null;
        for (AppleSubgenre subgenre : values()) {
            if (!subgenre.itunesName.equalsIgnoreCase(genre) && !subgenre.koreanItunesName.equalsIgnoreCase(genre)) {
                continue;
            }
            if (found != null) {
                return Optional.empty();
            }
            found = subgenre;
        }
        return Optional.ofNullable(found);
    }

    // 한국 장르의 이름(소문자, 두 스토어 표기). 곡의 장르 이름으로 국내 곡을 가릴 때
    public static Set<String> koreanItunesNames() {
        return KOREAN_ITUNES_NAMES;
    }

    // 이 장르의 인기곡에 나온 아티스트를 국내로 볼 수 있는지
    public boolean isKorean() {
        return KOREAN_GENRES.contains(this);
    }
}
