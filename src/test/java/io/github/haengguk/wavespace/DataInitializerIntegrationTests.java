package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.SongService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class DataInitializerIntegrationTests {

    @MockitoBean
    private MusicSearchService musicSearchService;

    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private PostCommentRepository postCommentRepository;
    @Autowired
    private ActivityRepository activityRepository;
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private SongService songService;
    @Autowired
    private PlatformTransactionManager transactionManager;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void seedRunsOnFlywaySchemaWithoutDuplicateReviews() {
        // 곡 수를 적게 두어 사용자·곡 조합이 겹치는 경우를 강제로 만듦
        List<ItunesResultDto> tracks = IntStream.range(0, 3).mapToObj(i -> {
            ItunesResultDto dto = new ItunesResultDto();
            dto.setTrackId(9_000_000_000L + i);
            dto.setTrackName("Seed Song " + i);
            dto.setArtistName("Seed Artist");
            dto.setCollectionName("Seed Album");
            dto.setPrimaryGenreName("Pop");
            dto.setReleaseDate("2020-05-01T07:00:00Z");
            return dto;
        }).toList();
        when(musicSearchService.searchMusic(anyString(), anyString())).thenReturn(tracks);

        DataInitializer initializer = new DataInitializer(userRepository, songRepository, reviewRepository,
                postRepository, postCommentRepository, passwordEncoder, musicSearchService, songService,
                activityRepository, followRepository, jdbcTemplate);

        TransactionTemplate template = new TransactionTemplate(transactionManager);
        Long reviewCount = template.execute(status -> {
            long before = reviewRepository.count();
            initializer.processInitialization();
            reviewRepository.flush();
            status.setRollbackOnly();
            return reviewRepository.count() - before;
        });

        assertThat(reviewCount).isPositive();
    }
}
