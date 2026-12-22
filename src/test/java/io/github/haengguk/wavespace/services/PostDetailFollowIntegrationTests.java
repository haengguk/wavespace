package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.dto.PostRequestDto;
import io.github.haengguk.wavespace.dto.PostResponseDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 글 상세의 작성자 팔로우 여부는 조회한 회원 기준
@PostgreSqlIntegrationTest
class PostDetailFollowIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private PostService postService;
    @Autowired
    private FollowService followService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private ObjectMapper objectMapper;

    private User author;
    private User viewer;
    private long postId;

    @BeforeEach
    void setUp() {
        author = newUser("pf-author");
        viewer = newUser("pf-viewer");
        PostRequestDto request = new PostRequestDto();
        request.setTitle("제목");
        request.setContent("본문");
        postId = postService.addPost(request, author.getId()).getId();
    }

    @Test
    void 작성자를_팔로우한_회원에게만_팔로우_중으로_내려간다() {
        assertThat(followedSeenBy(viewer.getId())).isFalse();

        followService.follow(viewer.getId(), author.getId());

        assertThat(followedSeenBy(viewer.getId())).isTrue();
        assertThat(followedSeenBy(newUser("pf-other").getId())).isFalse();
        assertThat(followedSeenBy(author.getId())).isFalse();
        assertThat(followedSeenBy(null)).isFalse();

        followService.unfollow(viewer.getId(), author.getId());

        assertThat(followedSeenBy(viewer.getId())).isFalse();
    }

    @Test
    void 탈퇴한_작성자는_남은_팔로우_행이_있어도_팔로우_중이_아니다() {
        followService.follow(viewer.getId(), author.getId());
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(author.getId()).orElseThrow().withdraw("unusable"));

        PostResponseDto seen = postService.getPostResponseDtoById(postId, viewer.getId());

        assertThat(seen.getUsername()).isEqualTo(User.WITHDRAWN_DISPLAY_NAME);
        assertThat(seen.getFollowedByMe()).isFalse();
    }

    @Test
    void 팔로우_여부를_조회하지_않는_목록은_필드를_내보내지_않는다() {
        followService.follow(viewer.getId(), author.getId());

        PostResponseDto listed = postService
                .getAllPosts(PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "id")), false, viewer.getId())
                .getContent().get(0);
        JsonNode listedJson = objectMapper.valueToTree(listed);
        JsonNode detailJson = objectMapper.valueToTree(postService.getPostResponseDtoById(postId, viewer.getId()));

        assertThat(listed.getId()).isEqualTo(postId);
        assertThat(listedJson.has("followedByMe")).isFalse();
        assertThat(detailJson.get("followedByMe").asBoolean()).isTrue();
    }

    private Boolean followedSeenBy(Long viewerId) {
        return postService.getPostResponseDtoById(postId, viewerId).getFollowedByMe();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }
}
