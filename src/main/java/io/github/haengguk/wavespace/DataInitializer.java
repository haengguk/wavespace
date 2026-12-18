package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.dto.ItunesResponseDto;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Follow;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.SongService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = false)
public class DataInitializer implements CommandLineRunner {

    private static final String LOCAL_PASSWORD = "1234";
    // 실행마다 같은 화면이 나오도록 난수를 고정한다.
    private static final long RANDOM_SEED = 20240601L;
    private static final int SONGS_PER_ARTIST = 5;
    private static final int FOLLOWS_PER_USER = 3;
    private static final int SIGNUP_SPREAD_DAYS = 60;

    private static final String[] ARTISTS = {
            "Daniel Caesar", "Oasis", "John Mayer", "Red Hot Chili Peppers", "Justin Bieber",
            "Ed Sheeran", "Coldplay", "BTS", "Shawn Mendes", "Stevie Ray Vaughan",
            "Taylor Swift", "Bruno Mars", "The Weeknd", "Post Malone", "Ariana Grande",
            "Drake", "Maroon 5", "Adele", "Imagine Dragons", "Dua Lipa"
    };

    private record SeedUser(String username, String bio, PreferredGenre... genres) {
    }

    private static final List<SeedUser> USERS = List.of(
            new SeedUser("새벽산책", "퇴근길에는 늘 이어폰을 끼고 걷습니다. 조용한 곡을 좋아해요.",
                    PreferredGenre.ALTERNATIVE, PreferredGenre.FOLK),
            new SeedUser("mellow_jin", "Late-night playlists and strong coffee.",
                    PreferredGenre.RNB, PreferredGenre.POP),
            new SeedUser("기타치는곰", "주말마다 합주실에 갑니다. 기타 톤 얘기라면 밤새울 수 있어요.",
                    PreferredGenre.ROCK, PreferredGenre.ALTERNATIVE),
            new SeedUser("sunny_day", "Pop for the morning, jazz for the evening.",
                    PreferredGenre.POP, PreferredGenre.JAZZ),
            new SeedUser("비오는날엔재즈", "비 오는 날 듣는 재즈 한 곡이면 충분합니다.",
                    PreferredGenre.JAZZ, PreferredGenre.CLASSICAL),
            new SeedUser("vinyl_hunter", "Digging for records on weekends. Sound quality nerd.",
                    PreferredGenre.ROCK, PreferredGenre.RNB),
            new SeedUser("달빛독서실", "공부할 때 듣는 가사 없는 음악을 모으고 있어요.",
                    PreferredGenre.CLASSICAL, PreferredGenre.SOUNDTRACK),
            new SeedUser("noonbit", "케이팝부터 힙합까지, 안무 영상도 같이 챙겨 봅니다.",
                    PreferredGenre.KPOP, PreferredGenre.HIPHOP),
            new SeedUser("lofi_cat", "Chill beats to code to.",
                    PreferredGenre.ELECTRONIC, PreferredGenre.HIPHOP),
            new SeedUser("한강러너", "러닝 템포에 맞는 곡을 찾는 중입니다. 추천 환영해요.",
                    PreferredGenre.ELECTRONIC, PreferredGenre.POP),
            new SeedUser("june_notes", "I keep a small notebook of lyrics that got me through the year.",
                    PreferredGenre.FOLK, PreferredGenre.ALTERNATIVE),
            new SeedUser("소리수집가", "처음 듣는 노래에 별점 매기는 게 취미입니다.",
                    PreferredGenre.ALTERNATIVE, PreferredGenre.POP));

    // 반 단위 정수(3.5점 = 7). 5점 쪽에 조금 더 싣되 반 별과 낮은 점수도 나오도록 한 가중 분포
    private static final byte[] RATING_HALF_POOL = {
            10, 10, 10, 10, 9, 9, 9, 8, 8, 8, 8, 8, 7, 7, 7, 6, 6, 5, 5, 4, 4, 3, 2, 1 };

    private static final String[][] COMMENTS_BY_RATING = {
            {},
            { "기대하고 들었는데 끝까지 집중하기가 힘들었어요.", "제 취향은 아니었어요. 멜로디가 기억에 남지 않네요." },
            { "후렴은 괜찮은데 나머지 구간이 조금 지루합니다.", "한두 번 들으면 충분한 곡 같아요.",
                    "프로듀싱은 깔끔한데 감정이 잘 안 와닿았어요." },
            { "무난하게 듣기 좋아요. 다만 다시 찾아 듣게 되지는 않네요.", "작업할 때 틀어 두기엔 괜찮습니다.",
                    "전반부가 특히 좋고 뒤로 갈수록 힘이 빠져요.", "나쁘지 않은데 앨범 다른 곡이 더 낫다고 생각해요." },
            { "퇴근길에 들으니 하루가 정리되는 기분이었어요.", "목소리 톤이 곡 분위기랑 잘 맞습니다.",
                    "베이스 라인이 계속 귀에 남아요.", "두 번째 벌스에서 분위기가 바뀌는 부분이 마음에 듭니다.",
                    "처음엔 평범한가 했는데 들을수록 매력이 있어요.", "비 오는 날 창가에서 듣기 딱 좋습니다." },
            { "몇 주째 반복 재생 중입니다. 질리지가 않아요.", "가사가 한 줄 한 줄 오래 남습니다.",
                    "드럼 사운드가 정말 시원해요. 이어폰으로 꼭 들어 보세요.", "후렴에서 소름이 돋았어요.",
                    "이 앨범에서 제일 좋아하는 곡이 됐어요.", "드라이브할 때 크게 틀면 기분이 확 풀립니다.",
                    "Honestly one of the best tracks I've heard this year." }
    };

    private static final String[] SONG_POST_TITLES = {
            "퇴근길에 듣기 좋은 곡이에요", "비 오는 날 꼭 들어 보세요", "러닝할 때 템포가 딱 맞아요",
            "처음 들었는데 바로 저장했어요", "새벽 감성 플레이리스트에 넣었어요", "드라이브 곡으로 추천합니다",
            "공부할 때 틀어 두면 좋아요", "이 곡의 기타 소리가 정말 좋아요"
    };

    private static final String[] SONG_POST_CONTENTS = {
            "하루를 마무리하는 시간에 들으면 마음이 차분해져요. 이어폰으로 한 번 들어 보세요.",
            "분위기가 과하지 않아서 몇 번을 들어도 편안합니다. 저는 요즘 이 곡으로 하루를 시작해요.",
            "후렴이 나오는 순간 걸음이 저절로 빨라져요. 운동할 때 들으면 기운이 납니다.",
            "추천받아 들었다가 한 번에 빠졌습니다. 아직 안 들어 보신 분들께 권하고 싶어요.",
            "밤에 불을 끄고 들으면 더 좋아요. 사운드가 꽤 섬세하게 쌓여 있습니다."
    };

    private static final String[][] FREE_POSTS = {
            { "요즘 즐겨 듣는 플레이리스트 공유해요", "계절이 바뀌니 듣는 음악도 바뀌네요. 여러분은 요즘 어떤 곡을 자주 들으세요?" },
            { "이어폰 추천 부탁드려요", "출퇴근용으로 가볍고 소리가 또렷한 이어폰을 찾고 있습니다. 써 보신 분 계시면 알려 주세요." },
            { "공연 다녀오신 분 후기 듣고 싶어요", "올해 첫 공연을 예매했는데 처음이라 떨려요. 준비물이나 팁이 있을까요?" },
            { "가사가 좋은 노래 모아 봐요", "가사 때문에 오래 기억에 남는 곡이 있다면 소개해 주세요. 저는 한 줄 때문에 반복해서 들은 곡이 있어요." },
            { "기타 입문 곡 추천해 주세요", "기타를 배운 지 한 달 됐어요. 코드가 쉬우면서도 들을 맛이 나는 곡이 있을까요?" },
            { "LP 모으시는 분 계신가요?", "턴테이블을 처음 들였어요. 입문용으로 좋은 음반이나 관리 요령을 알려 주세요." }
    };

    private static final String[] POST_COMMENTS = {
            "저도 비슷하게 느꼈어요. 공감합니다!", "추천 감사해요, 오늘 퇴근길에 들어 볼게요.",
            "이 곡이라면 저는 후반부가 제일 좋더라고요.", "플레이리스트에 바로 담았습니다.",
            "혹시 비슷한 분위기의 다른 곡도 알려 주실 수 있나요?", "듣고 왔어요. 생각보다 훨씬 좋네요.",
            "저는 처음엔 별로였는데 몇 번 듣다 보니 계속 생각나더라고요.", "좋은 글 감사합니다. 다른 분들 의견도 궁금해요.",
            "이어폰으로 들으니 확실히 차이가 나네요."
    };

    private final UserRepository userRepository;
    private final SongRepository songRepository;
    private final ReviewRepository reviewRepository;
    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final PasswordEncoder passwordEncoder;
    private final MusicSearchService musicSearchService;
    private final SongService songService;
    private final ActivityRepository activityRepository;
    private final FollowRepository followRepository;
    private final JdbcTemplate jdbcTemplate;

    public DataInitializer(UserRepository userRepository,
            SongRepository songRepository,
            ReviewRepository reviewRepository,
            PostRepository postRepository,
            PostCommentRepository postCommentRepository,
            PasswordEncoder passwordEncoder,
            MusicSearchService musicSearchService,
            SongService songService,
            ActivityRepository activityRepository,
            FollowRepository followRepository,
            JdbcTemplate jdbcTemplate) {
        this.userRepository = userRepository;
        this.songRepository = songRepository;
        this.reviewRepository = reviewRepository;
        this.postRepository = postRepository;
        this.postCommentRepository = postCommentRepository;
        this.passwordEncoder = passwordEncoder;
        this.musicSearchService = musicSearchService;
        this.songService = songService;
        this.activityRepository = activityRepository;
        this.followRepository = followRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) throws Exception {
        // 초기 데이터 생성 때문에 서버 시작이 늦어지지 않도록 백그라운드에서 실행한다.
        CompletableFuture.runAsync(() -> {
            try {
                if (userRepository.count() > 0) {
                    return;
                }
                processInitialization();
            } catch (Exception e) {
                System.err.println("❌ [DataInitializer] 데이터 초기화 중 오류 발생: " + e.getMessage());
                e.printStackTrace();
            }
        });
    }

    // 외부 API 호출이 포함돼 전체 초기화를 하나의 트랜잭션으로 묶지 않는다.
    public void processInitialization() {
        Random random = new Random(RANDOM_SEED);

        List<Song> songPool = songRepository.saveAll(fetchSongs());
        if (songPool.isEmpty()) {
            return;
        }
        List<User> userPool = userRepository.saveAll(createUsers());

        List<Review> reviews = reviewRepository.saveAll(createReviews(userPool, songPool, random));
        List<Post> posts = postRepository.saveAll(createPosts(userPool, songPool, random));
        createComments(posts, userPool, random);
        // 팔로우 시드는 마지막에 난수를 쓰므로 위 데이터는 이전 실행과 같게 유지
        createFollows(userPool, random);
        createActivities(reviews, posts);
        createSignupsAndVisits(userPool);

        for (Song song : songPool) {
            songService.updateSongStats(song.getId());
        }
    }

    // 관리자 대시보드를 로컬에서 볼 수 있도록 가입 시각을 최근 60일에 흩뜨리고 가입일부터 오늘까지 방문 기록 생성.
    // 가입 시각은 엔티티에 변경 메서드가 없어 SQL로 덮어씀. 별도 난수라 위 시드 데이터는 이전 실행과 같음
    private void createSignupsAndVisits(List<User> users) {
        Random random = new Random(RANDOM_SEED + 1);
        LocalDate today = LocalDate.now(ClockConfig.SERVICE_ZONE);
        List<Object[]> signups = new ArrayList<>();
        List<Object[]> visits = new ArrayList<>();
        for (User user : users) {
            LocalDateTime createdAt = LocalDateTime.now()
                    .minusDays(random.nextInt(SIGNUP_SPREAD_DAYS))
                    .minusMinutes(random.nextInt(1440));
            signups.add(new Object[] { Timestamp.valueOf(createdAt), user.getId() });

            // 회원마다 자주 오는 정도를 다르게 두어 재방문 표가 한 색으로 칠해지지 않게 함
            double visitRate = 0.15 + random.nextDouble() * 0.65;
            LocalDate signupDate = createdAt.toLocalDate();
            for (LocalDate day = signupDate; !day.isAfter(today); day = day.plusDays(1)) {
                if (day.equals(signupDate) || random.nextDouble() < visitRate) {
                    visits.add(new Object[] { Date.valueOf(day), user.getId() });
                }
            }
        }
        jdbcTemplate.batchUpdate("UPDATE users SET created_at = ? WHERE id = ?", signups);
        jdbcTemplate.batchUpdate("INSERT INTO user_daily_visits (visit_date, user_id) VALUES (?, ?) "
                + "ON CONFLICT (visit_date, user_id) DO NOTHING", visits);
    }

    // 사용자마다 자기 자신을 뺀 3명을 팔로우해 로컬 피드가 비지 않게 함
    private void createFollows(List<User> users, Random random) {
        List<Follow> follows = new ArrayList<>();
        for (User follower : users) {
            List<User> candidates = new ArrayList<>(users);
            candidates.remove(follower);
            Collections.shuffle(candidates, random);
            for (User followee : candidates.subList(0, FOLLOWS_PER_USER)) {
                follows.add(new Follow(follower, followee));
            }
        }
        followRepository.saveAll(follows);
    }

    // 활동 id 순서가 작성 시각 순서와 같도록 시간순으로 저장
    private void createActivities(List<Review> reviews, List<Post> posts) {
        List<Activity> activities = new ArrayList<>();
        reviews.forEach(review -> activities.add(Activity.ofReview(review)));
        posts.forEach(post -> activities.add(Activity.ofPost(post)));
        activities.sort(Comparator.comparing(Activity::getCreatedAt));
        activityRepository.saveAll(activities);
    }

    private List<Song> fetchSongs() {
        List<Song> songPool = new ArrayList<>();
        Set<Long> seenTrackIds = new HashSet<>();
        for (String artist : ARTISTS) {
            try {
                List<ItunesResponseDto.ItunesResultDto> results = musicSearchService.searchMusic(artist, "artist");
                int count = 0;
                for (ItunesResponseDto.ItunesResultDto dto : results) {
                    if (count >= SONGS_PER_ARTIST) {
                        break;
                    }
                    if (dto.getTrackId() == null || !seenTrackIds.add(dto.getTrackId())) {
                        continue;
                    }
                    songPool.add(dto.toSong());
                    count++;
                }
            } catch (Exception e) {
                // 한 아티스트 조회가 실패해도 나머지 초기화는 계속한다.
            }
        }
        return songPool;
    }

    private List<User> createUsers() {
        String encodedPassword = passwordEncoder.encode(LOCAL_PASSWORD);
        List<User> users = new ArrayList<>();
        for (SeedUser seed : USERS) {
            User user = new User(seed.username(), seed.username(), encodedPassword);
            user.setBio(seed.bio());
            user.replacePreferredGenres(Set.of(seed.genres()));
            user.completeOnboarding();
            users.add(user);
        }
        return users;
    }

    // 곡마다 서로 다른 2~6명이 평가한다. 사용자·곡 유니크 제약을 넘지 않도록 곡 안에서 사용자를 섞어 뽑는다.
    private List<Review> createReviews(List<User> users, List<Song> songs, Random random) {
        List<Review> reviews = new ArrayList<>();
        for (Song song : songs) {
            List<User> candidates = new ArrayList<>(users);
            Collections.shuffle(candidates, random);
            int reviewerCount = 2 + random.nextInt(5);
            for (User reviewer : candidates.subList(0, reviewerCount)) {
                byte ratingHalf = RATING_HALF_POOL[random.nextInt(RATING_HALF_POOL.length)];
                Review review = new Review();
                review.setUser(reviewer);
                review.setSong(song);
                review.setRatingHalf(ratingHalf);
                // 별점만 남기는 리뷰도 섞는다.
                if (random.nextInt(5) != 0) {
                    String[] pool = COMMENTS_BY_RATING[(ratingHalf + 1) / 2];
                    review.setComment(pool[random.nextInt(pool.length)]);
                }
                review.setCreatedAt(LocalDateTime.now()
                        .minusDays(random.nextInt(120))
                        .minusMinutes(random.nextInt(1440)));
                reviews.add(review);
            }
        }
        return reviews;
    }

    private List<Post> createPosts(List<User> users, List<Song> songs, Random random) {
        List<Post> posts = new ArrayList<>();
        int songPostCount = Math.min(SONG_POST_TITLES.length * 2, songs.size());
        for (int i = 0; i < songPostCount; i++) {
            Post post = newPost(users.get(random.nextInt(users.size())), random);
            post.setSong(songs.get(random.nextInt(songs.size())));
            post.setTitle(SONG_POST_TITLES[i % SONG_POST_TITLES.length]);
            post.setContent(SONG_POST_CONTENTS[random.nextInt(SONG_POST_CONTENTS.length)]);
            posts.add(post);
        }
        for (String[] free : FREE_POSTS) {
            Post post = newPost(users.get(random.nextInt(users.size())), random);
            post.setTitle(free[0]);
            post.setContent(free[1]);
            posts.add(post);
        }
        return posts;
    }

    private Post newPost(User author, Random random) {
        Post post = new Post();
        post.setUser(author);
        post.setCreatedAt(LocalDateTime.now().minusDays(random.nextInt(30)).minusMinutes(random.nextInt(1440)));
        return post;
    }

    // 게시글마다 0~4개, 작성자 본인을 제외한 사용자가 단다. 댓글 수 컬럼도 함께 맞춘다.
    private void createComments(List<Post> posts, List<User> users, Random random) {
        List<PostComment> comments = new ArrayList<>();
        for (Post post : posts) {
            int commentCount = random.nextInt(5);
            for (int i = 0; i < commentCount; i++) {
                User commenter = users.get(random.nextInt(users.size()));
                if (commenter.getId().equals(post.getUser().getId())) {
                    continue;
                }
                PostComment comment = new PostComment();
                comment.setPost(post);
                comment.setUser(commenter);
                comment.setComment(POST_COMMENTS[random.nextInt(POST_COMMENTS.length)]);
                comment.setCreatedAt(post.getCreatedAt().plusMinutes(random.nextInt(600) + 1));
                comments.add(comment);
                post.increaseCommentCount();
            }
        }
        postCommentRepository.saveAll(comments);
        postRepository.saveAll(posts);
    }
}
