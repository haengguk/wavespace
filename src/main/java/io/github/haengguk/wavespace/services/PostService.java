package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.PostNoticeResponseDto;
import io.github.haengguk.wavespace.dto.PostRequestDto;
import io.github.haengguk.wavespace.dto.PostResponseDto;
import io.github.haengguk.wavespace.dto.RecommendedSongResponseDto;
import io.github.haengguk.wavespace.dto.SongPostResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostLike;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.PostLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.SongMention;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class PostService {

    // 글 1개짜리 곡끼리 최신순으로 줄 세우는 일 방지
    private static final int MIN_POPULAR_SONG_AUTHORS = 2;

    private final PostRepository postRepository;
    private final SongService songService;
    private final PostLikeRepository postLikeRepository;
    private final UserRepository userRepository;
    private final TransactionTemplate transactionTemplate;
    private final ActivityRepository activityRepository;
    private final NotificationService notificationService;
    private final SongRepository songRepository;
    private final FollowRepository followRepository;
    private final AdminGuard adminGuard;
    private final Clock clock;
    private final int popularSongsDays;

    public PostService(PostRepository postRepository,
            SongService songService,
            PostLikeRepository postLikeRepository,
            UserRepository userRepository,
            TransactionTemplate transactionTemplate,
            ActivityRepository activityRepository,
            NotificationService notificationService,
            SongRepository songRepository,
            FollowRepository followRepository,
            AdminGuard adminGuard,
            Clock clock,
            @Value("${wavespace.board.popular-songs-days:30}") int popularSongsDays) {
        this.postRepository = postRepository;
        this.songService = songService;
        this.postLikeRepository = postLikeRepository;
        this.userRepository = userRepository;
        this.transactionTemplate = transactionTemplate;
        this.activityRepository = activityRepository;
        this.notificationService = notificationService;
        this.songRepository = songRepository;
        this.followRepository = followRepository;
        this.adminGuard = adminGuard;
        this.clock = clock;
        this.popularSongsDays = popularSongsDays;
    }

    @Transactional
    public void togglePostLike(Long postId, Long userId) {
        User user = userRepository.getReferenceById(userId);
        Post post = postRepository.findByIdForUpdate(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다"));
        Optional<PostLike> existingLike = postLikeRepository
                .findByUserAndPost(user, post);

        if (existingLike.isPresent()) {
            postLikeRepository.delete(existingLike.get());
            post.decreaseLikeCount();
            notificationService.cancelPostLike(postId, userId);
        } else {
            postLikeRepository.save(new PostLike(user, post));
            post.increaseLikeCount();
            notificationService.notifyPostLike(post, userId);
        }
    }

    // 곡 조회·생성(외부 호출 포함)은 트랜잭션 밖에서 끝내고, 게시글 저장만 하나의 트랜잭션으로 묶는다.
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public PostResponseDto addPost(PostRequestDto requestDto, Long userId) {
        // 권한 없는 요청이 외부 곡 조회까지 가지 않도록 먼저 확인
        if (requestDto.isNotice()) {
            adminGuard.requireAdmin(userId);
        }
        // 곡을 고른 글이면 곡을 찾거나 만들어 연결
        Song song = requestDto.getItunesTrackId() == null ? null : songService.findOrCreate(requestDto.getItunesTrackId());
        return transactionTemplate.execute(status -> savePost(requestDto, song, userId));
    }

    // 사용자 참조는 응답 변환 때 작성자 이름을 읽을 수 있도록 저장과 같은 트랜잭션 안에서 만든다.
    private PostResponseDto savePost(PostRequestDto requestDto, Song song, Long userId) {
        Post post = new Post();
        post.setTitle(requestDto.getTitle());
        post.setContent(requestDto.getContent());
        post.setCreatedAt(LocalDateTime.now());
        post.setUser(userRepository.getReferenceById(userId));
        post.setSong(song);
        if (requestDto.isNotice()) {
            putUpNotice(post);
        }

        Post savedPost = postRepository.save(post);
        // 활동 기록은 글과 같은 트랜잭션
        activityRepository.save(Activity.ofPost(savedPost));
        return PostResponseDto.from(savedPost);
    }

    // 공지를 맨 위에 따로 보이는 화면은 excludeNotices로 중복 방지
    public Page<PostResponseDto> getAllPosts(Pageable pageable, boolean excludeNotices, Long viewerId) {
        Page<Post> posts = excludeNotices
                ? postRepository.findByNoticeAtIsNullAndDeletedAtIsNull(pageable)
                : postRepository.findByDeletedAtIsNull(pageable);
        return withLiked(posts, viewerId);
    }

    public List<PostNoticeResponseDto> getNotices() {
        return postRepository.findByNoticeAtIsNotNullAndDeletedAtIsNullOrderByNoticeAtDescIdDesc().stream()
                .map(PostNoticeResponseDto::from)
                .toList();
    }

    @Transactional
    public void changeNotice(Long id, boolean notice, Long userId) {
        adminGuard.requireAdmin(userId);
        Post post = postRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다"));
        if (!post.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "직접 쓴 글만 공지로 올리거나 내릴 수 있습니다.");
        }
        if (notice) {
            putUpNotice(post);
        } else {
            post.changeNotice(false);
        }
    }

    // 새로 올릴 때만 개수 확인. 이미 공지인 글을 다시 올리는 요청은 그대로 통과
    private void putUpNotice(Post post) {
        if (!post.isNotice() && postRepository.countByNoticeAtIsNotNullAndDeletedAtIsNull() >= Post.MAX_NOTICES) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "공지는 최대 " + Post.MAX_NOTICES + "개까지 올릴 수 있습니다. 기존 공지를 먼저 내려 주세요.");
        }
        post.changeNotice(true);
    }

    // 최근 기간에 곡을 첨부해 글을 쓴 사람이 많은 순. 누적 집계로 순위가 굳는 일 방지
    public List<RecommendedSongResponseDto> getMostMentionedSongs(int size) {
        LocalDateTime since = LocalDateTime.now(clock).minusDays(popularSongsDays);
        List<SongMention> mentions = postRepository.findSongMentionsSince(since);
        if (mentions.isEmpty()) {
            return List.of();
        }
        Set<Long> songIds = mentions.stream().map(SongMention::songId).collect(Collectors.toSet());
        Map<Long, Song> songs = songRepository.findAllById(songIds).stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));
        return MentionedSongs.rank(mentions, songs, MIN_POPULAR_SONG_AUTHORS, size);
    }

    public List<SongPostResponseDto> getPostsBySong(Long songId, int size) {
        songService.getSongById(songId);
        Pageable latest = PageRequest.of(0, size, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        return postRepository.findBySongIdAndDeletedAtIsNull(songId, latest)
                .stream()
                .map(SongPostResponseDto::from)
                .toList();
    }

    private Page<PostResponseDto> withLiked(Page<Post> page, Long viewerId) {
        Set<Long> likedIds = findLikedPostIds(viewerId, page.getContent());
        return page.map(post -> PostResponseDto.from(post, likedIds.contains(post.getId())));
    }

    // 비로그인이거나 목록이 비면 조회하지 않고, 그 외에는 목록 전체를 한 번의 쿼리로 확인한다.
    private Set<Long> findLikedPostIds(Long viewerId, Collection<Post> posts) {
        if (viewerId == null || posts.isEmpty()) {
            return Set.of();
        }
        List<Long> postIds = posts.stream().map(Post::getId).toList();
        return postLikeRepository.findLikedPostIds(viewerId, postIds).stream().collect(Collectors.toSet());
    }

    private Post getPostById(Long id) {
        return postRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다"));
    }

    @Transactional(readOnly = true)
    public PostResponseDto getPostResponseDtoById(Long id, Long viewerId) {
        Post post = getPostById(id);
        return PostResponseDto.from(post, findLikedPostIds(viewerId, List.of(post)).contains(id),
                isFollowedBy(viewerId, post.getUser()));
    }

    private boolean isFollowedBy(Long viewerId, User author) {
        return viewerId != null && author != null && !author.isWithdrawn() && !viewerId.equals(author.getId())
                && followRepository.existsByFollowerIdAndFolloweeId(viewerId, author.getId());
    }

    @Transactional
    public void deletePostById(Long id, Long userId) {
        Post post = getPostById(id);
        validateWriter(post, userId);
        post.markDeleted();
    }

    // 신고 숨기기. 작성자 확인만 생략한 작성자 삭제와 같은 경로
    @Transactional
    public void hidePost(Long id) {
        getPostById(id).markDeleted();
    }

    // 글 작성과 같은 이유로 곡 조회·생성은 트랜잭션 밖. 남의 글 수정 요청이 외부 곡 조회까지 가지 않도록 작성자 먼저 확인
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public PostResponseDto updatePostById(Long id, PostRequestDto postRequestDto, Long userId) {
        Long itunesTrackId = postRequestDto.getItunesTrackId();
        if (itunesTrackId == null) {
            return transactionTemplate.execute(status -> applyUpdate(id, postRequestDto, null, userId));
        }
        transactionTemplate.executeWithoutResult(status -> validateWriter(getPostById(id), userId));
        Song song = songService.findOrCreate(itunesTrackId);
        return transactionTemplate.execute(status -> applyUpdate(id, postRequestDto, song, userId));
    }

    private PostResponseDto applyUpdate(Long id, PostRequestDto postRequestDto, Song song, Long userId) {
        Post existingPost = postRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다."));

        validateWriter(existingPost, userId);

        existingPost.update(postRequestDto.getTitle(), postRequestDto.getContent());
        if (song != null) {
            existingPost.setSong(song);
        } else if (postRequestDto.isRemoveSong()) {
            existingPost.setSong(null);
        }
        return PostResponseDto.from(existingPost, findLikedPostIds(userId, List.of(existingPost)).contains(id));
    }

    private void validateWriter(Post post, Long userId) {
        if (!post.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "게시글 작성자만 수정하거나 삭제할 수 있습니다.");
        }
    }
}
