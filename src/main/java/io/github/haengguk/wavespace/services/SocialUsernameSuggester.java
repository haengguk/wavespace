package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.SocialProvider;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.regex.Pattern;

// 가입 화면에 미리 채울 아이디 추천값. 이메일 앞부분을 아이디 규칙에 맞게 다듬고, 사용 중이면 숫자를 붙임
@Component
public class SocialUsernameSuggester {

    private static final int MIN_LENGTH = 2;
    private static final int MAX_LENGTH = 20;
    private static final int SUFFIX_DIGITS = 4;
    private static final int MAX_ATTEMPTS = 10;
    private static final Pattern DISALLOWED = Pattern.compile("[^가-힣A-Za-z0-9_]");

    private final UsernameService usernameService;
    private final SecureRandom random = new SecureRandom();

    public SocialUsernameSuggester(UsernameService usernameService) {
        this.usernameService = usernameService;
    }

    // 가입 티켓에 넣을 때와 화면에 보일 때 모두 쓰므로 DB를 조회하지 않는 기본형과 중복 확인형을 나눔
    public String suggest(String email, SocialProvider provider) {
        return base(email, provider);
    }

    public String availableFrom(String suggested) {
        String base = suggested == null || suggested.isBlank() ? "user" : suggested;
        if (usernameService.isAvailable(base)) {
            return base;
        }
        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            String suffix = String.format("%0" + SUFFIX_DIGITS + "d", random.nextInt((int) Math.pow(10, SUFFIX_DIGITS)));
            String trimmed = base.substring(0, Math.min(base.length(), MAX_LENGTH - SUFFIX_DIGITS));
            String candidate = trimmed + suffix;
            if (usernameService.isAvailable(candidate)) {
                return candidate;
            }
        }
        // 끝내 못 찾으면 비워 두어 사용자가 직접 정함
        return "";
    }

    private static String base(String email, SocialProvider provider) {
        String local = email == null || email.indexOf('@') <= 0 ? provider.registrationId()
                : email.substring(0, email.indexOf('@'));
        String cleaned = DISALLOWED.matcher(local).replaceAll("");
        if (cleaned.length() > MAX_LENGTH) {
            cleaned = cleaned.substring(0, MAX_LENGTH);
        }
        return cleaned.length() < MIN_LENGTH ? provider.registrationId() : cleaned;
    }
}
