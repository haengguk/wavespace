package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.CandidateRejectReason;
import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 자동으로 모은 아티스트를 등록하기 전의 품질 거르기. 사용자가 평가하거나 담은 아티스트의 등록 경로에서는 쓰지 않음
@Component
public class CandidateScreening {

    // 들을 수 있는 곡이 이보다 적으면 제외
    static final int MIN_SONGS = 3;

    // 기본 스토어와 한국 스토어의 노래방, 운동, 어린이, 코미디, 낭독 장르와 그 하위 장르(2026-12-16 Apple 장르표)
    private static final Set<String> NOISE_GENRES = Set.of(
            "karaoke", "가라오케",
            "fitness & workout", "피트니스 및 운동", "exercise", "운동",
            "children's music", "어린이 음악", "lullabies", "자장가", "sing-along", "싱어롱", "stories", "동화",
            "comedy", "코미디", "novelty", "노블티", "standup comedy", "스탠드 업 코미디",
            "spoken word", "낭송");

    // 영문은 글자·숫자가 앞뒤에 붙지 않은 단어만. Discover, Undercover, Coverdale이 걸리지 않게 함
    private static final String WORD_START = "(?<![\\p{L}\\p{N}])";
    private static final String WORD_END = "(?![\\p{L}\\p{N}])";
    private static final int IGNORE_CASE = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

    private static final Pattern NOISE = Pattern.compile(WORD_START
            + "(?:karaoke|backing\\s+tracks?|white\\s+noise|rain\\s+sounds?|deep\\s+sleep|sleep\\s+music|study\\s+music"
            + "|in\\s+the\\s+style\\s+of|christmas\\s+(?:songs?|music|carols?|hits))" + WORD_END
            + "|노래방|백색\\s*소음|수면\\s*음악|크리스마스\\s*(?:캐롤|캐럴|음악)|"
            + WORD_START + "(?-i:MR)\\s*반주", IGNORE_CASE);
    // Cover Drive, Sleep Token 같은 실제 밴드도 쓰는 말이라 곡까지 확인. 디스커버리·언더커버·리커버는 제외
    private static final Pattern AMBIGUOUS = Pattern.compile(WORD_START
            + "(?:covers?|tributes?|sleep|meditations?|lullab(?:y|ies))" + WORD_END
            + "|(?<!디스|언더|리|레)커버|트리뷰트", IGNORE_CASE);

    private static final Pattern BRACKET = Pattern.compile("[(\\[]([^()\\[\\]]*)[)\\]]");
    private static final Pattern CREDIT = Pattern.compile("^\\s*(?:feat|ft|with|prod)" + WORD_END, IGNORE_CASE);
    private static final Pattern BACKING = Pattern.compile(
            WORD_START + "(?:inst|instrumental|karaoke)" + WORD_END + "|노래방|반주", IGNORE_CASE);
    // 대문자만. Mr. Brightside, Mr.Mr.와 구분
    private static final Pattern MR = Pattern.compile(WORD_START + "MR(?![\\p{L}\\p{N}.])");

    // 이름·장르로 거르지 않을 아티스트. 설정으로 허용한 아티스트와 직접 고른 명단
    private final Set<Long> allowedArtistIds;

    public CandidateScreening(CatalogExpandProperties properties, PickedArtists pickedArtists) {
        Set<Long> allowed = new HashSet<>(properties.allowedArtistIds());
        allowed.addAll(pickedArtists.ids());
        this.allowedArtistIds = Set.copyOf(allowed);
    }

    public Set<Long> allowedArtistIds() {
        return allowedArtistIds;
    }

    // 조회하기 전에 이름만으로 거름. 애매한 단어는 곡을 봐야 알 수 있어 통과
    public boolean rejectsName(Long itunesArtistId, String name) {
        return !allowedArtistIds.contains(itunesArtistId) && NOISE.matcher(normalize(name)).find();
    }

    // songs는 중복을 묶고 미리듣기가 되는 곡. 허용한 아티스트도 곡 수는 확인
    public Optional<CandidateRejectReason> judge(Long itunesArtistId, String name, String artistGenre,
            List<ItunesResultDto> songs) {
        if (!allowedArtistIds.contains(itunesArtistId)) {
            if (isNoiseGenre(artistGenre) || atLeastHalf(songs, song -> isNoiseGenre(song.getPrimaryGenreName()))) {
                return Optional.of(CandidateRejectReason.GENRE);
            }
            String normalized = normalize(name);
            if (NOISE.matcher(normalized).find() || (AMBIGUOUS.matcher(normalized).find()
                    && atLeastHalf(songs, song -> isNoiseSong(song, normalized)))) {
                return Optional.of(CandidateRejectReason.NAME);
            }
        }
        return withoutBackingTracks(songs).size() < MIN_SONGS
                ? Optional.of(CandidateRejectReason.TOO_FEW_SONGS) : Optional.empty();
    }

    // 반주만 있는 곡은 대표곡에서 뺌. 아티스트를 거르는 기준은 아님
    public static List<ItunesResultDto> withoutBackingTracks(List<ItunesResultDto> songs) {
        return songs.stream().filter(song -> !isBackingTrack(song.getTrackName())).toList();
    }

    static boolean isBackingTrack(String title) {
        Matcher bracket = BRACKET.matcher(normalize(title));
        while (bracket.find()) {
            String note = bracket.group(1);
            if (!CREDIT.matcher(note).find() && (BACKING.matcher(note).find() || MR.matcher(note).find())) {
                return true;
            }
        }
        return false;
    }

    private static boolean isNoiseSong(ItunesResultDto song, String artistName) {
        return isBackingTrack(song.getTrackName())
                || isNoiseText(song.getTrackName(), artistName)
                || isNoiseText(song.getCollectionName(), artistName);
    }

    // 애매한 단어는 자기 이름을 뺀 나머지에서만 찾음. Sleep의 앨범 Sleep's Holy Mountain이 근거가 되지 않게 함
    private static boolean isNoiseText(String text, String artistName) {
        String normalized = normalize(text);
        String rest = Pattern.compile(Pattern.quote(artistName), IGNORE_CASE).matcher(normalized).replaceAll(" ");
        return NOISE.matcher(normalized).find() || AMBIGUOUS.matcher(rest).find();
    }

    private static boolean isNoiseGenre(String genre) {
        return genre != null && NOISE_GENRES.contains(genre.toLowerCase(Locale.ROOT));
    }

    private static boolean atLeastHalf(List<ItunesResultDto> songs, Predicate<ItunesResultDto> condition) {
        return !songs.isEmpty() && songs.stream().filter(condition).count() * 2 >= songs.size();
    }

    // 전각 괄호와 전각 영문도 같은 글자로 봄
    private static String normalize(String text) {
        return text == null ? "" : Normalizer.normalize(text, Normalizer.Form.NFKC).trim();
    }
}
