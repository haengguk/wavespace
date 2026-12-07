package io.github.haengguk.wavespace.dto;

public record AuthResponseDto(String accessToken, String tokenType, long expiresIn, AuthUserDto user) {

    public static final String BEARER = "Bearer";

    public static AuthResponseDto bearer(String accessToken, long expiresInSeconds, AuthUserDto user) {
        return new AuthResponseDto(accessToken, BEARER, expiresInSeconds, user);
    }
}
