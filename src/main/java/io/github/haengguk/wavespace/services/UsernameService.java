package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.UsernameAvailabilityResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.validation.ReservedUsernames;
import io.github.haengguk.wavespace.validation.UsernameFormat;
import io.github.haengguk.wavespace.validation.UsernameFormatValidator;
import org.springframework.stereotype.Service;

// 새로 정하거나 바꾸는 사용자 이름의 사용 가능 여부. 가입·소셜 가입·변경·실시간 확인이 같은 판단을 씀
@Service
public class UsernameService {

    private final UserRepository userRepository;
    private final RateLimiter rateLimiter;

    public UsernameService(UserRepository userRepository, RateLimiter rateLimiter) {
        this.userRepository = userRepository;
        this.rateLimiter = rateLimiter;
    }

    // 로그인했으면 본인 이름(대소문자만 다른 값 포함)은 쓸 수 있는 이름으로 판단
    public UsernameAvailabilityResponseDto availability(String username, Long viewerId, String clientIp) {
        rateLimiter.consume(RateLimitRule.USER_SEARCH_IP, clientIp);
        Rejection rejection = check(username, viewerId == null ? UserService.NO_USER_ID : viewerId);
        return rejection == null
                ? new UsernameAvailabilityResponseDto(true, null, null)
                : new UsernameAvailabilityResponseDto(false, rejection.name(), rejection.message);
    }

    public void assertAvailable(String username, Long exceptUserId) {
        Rejection rejection = check(username, exceptUserId);
        if (rejection != null) {
            throw new BusinessException(rejection.errorCode, rejection.message);
        }
    }

    public boolean isAvailable(String username) {
        return check(username, UserService.NO_USER_ID) == null;
    }

    private Rejection check(String username, Long exceptUserId) {
        if (!UsernameFormatValidator.matches(username)) {
            return Rejection.INVALID;
        }
        if (ReservedUsernames.isReserved(username)) {
            return Rejection.RESERVED;
        }
        if (userRepository.existsByUsernameLower(username, exceptUserId)) {
            return Rejection.TAKEN;
        }
        return null;
    }

    private enum Rejection {
        INVALID(ErrorCode.BAD_REQUEST, UsernameFormat.MESSAGE),
        RESERVED(ErrorCode.BAD_REQUEST, "사용할 수 없는 사용자 이름입니다."),
        TAKEN(ErrorCode.CONFLICT, UserService.DUPLICATE_USERNAME_MESSAGE);

        private final ErrorCode errorCode;
        private final String message;

        Rejection(ErrorCode errorCode, String message) {
            this.errorCode = errorCode;
            this.message = message;
        }
    }
}
