package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.FollowUserResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Follow;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Collection;
import java.util.List;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class FollowService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;

    private final FollowRepository followRepository;
    private final UserRepository userRepository;
    private final TransactionTemplate transactionTemplate;
    private final NotificationService notificationService;

    public FollowService(FollowRepository followRepository, UserRepository userRepository,
            TransactionTemplate transactionTemplate, NotificationService notificationService) {
        this.followRepository = followRepository;
        this.userRepository = userRepository;
        this.transactionTemplate = transactionTemplate;
        this.notificationService = notificationService;
    }

    // 유니크 제약 위반 뒤에는 PostgreSQL이 트랜잭션을 중단시키므로 삽입만 짧은 트랜잭션으로 분리하고 위반은 밖에서 처리.
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void follow(Long followerId, Long followeeId) {
        if (validateTarget(followerId, followeeId).isOperator()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "운영자 계정은 팔로우할 수 없습니다.");
        }
        if (followRepository.existsByFollowerIdAndFolloweeId(followerId, followeeId)) {
            return;
        }
        try {
            transactionTemplate.executeWithoutResult(status -> {
                followRepository.saveAndFlush(new Follow(
                        userRepository.getReferenceById(followerId), userRepository.getReferenceById(followeeId)));
                notificationService.notifyFollow(followerId, followeeId);
            });
        } catch (DataIntegrityViolationException e) {
            // 동시에 들어온 같은 요청이 먼저 저장했으면 팔로우된 상태이므로 성공
        }
    }

    @Transactional
    public void unfollow(Long followerId, Long followeeId) {
        validateTarget(followerId, followeeId);
        followRepository.deleteByFollowerIdAndFolloweeId(followerId, followeeId);
        notificationService.cancelFollow(followerId, followeeId);
    }

    public Page<FollowUserResponseDto> getFollowers(Long userId, int page, int size, Long viewerId) {
        findActiveUser(userId);
        Page<User> users = followRepository.findFollowers(userId, pageOf(page, size)).map(Follow::getFollower);
        return withFollowedByMe(users, viewerId);
    }

    public Page<FollowUserResponseDto> getFollowing(Long userId, int page, int size, Long viewerId) {
        findActiveUser(userId);
        Page<User> users = followRepository.findFollowing(userId, pageOf(page, size)).map(Follow::getFollowee);
        return withFollowedByMe(users, viewerId);
    }

    // 비로그인이거나 목록이 비면 조회하지 않고, 그 외에는 목록 전체를 한 번의 쿼리로 확인
    private Set<Long> findFollowedUserIds(Long viewerId, Collection<Long> userIds) {
        if (viewerId == null || userIds.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(followRepository.findFollowedUserIds(viewerId, userIds));
    }

    private Page<FollowUserResponseDto> withFollowedByMe(Page<User> users, Long viewerId) {
        List<Long> userIds = users.getContent().stream().map(User::getId).toList();
        Set<Long> followedIds = findFollowedUserIds(viewerId, userIds);
        return users.map(user -> FollowUserResponseDto.of(user, followedIds.contains(user.getId())));
    }

    private PageRequest pageOf(int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize);
    }

    private User validateTarget(Long followerId, Long followeeId) {
        if (followerId.equals(followeeId)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "자기 자신은 팔로우할 수 없습니다.");
        }
        return findActiveUser(followeeId);
    }

    // 탈퇴했거나 없는 사용자는 구분하지 않고 같은 404로 응답
    private User findActiveUser(Long userId) {
        return userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
    }
}
