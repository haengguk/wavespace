package io.github.haengguk.wavespace.models;

public final class Texts {

    // 곡·앨범·차트 표의 열 길이
    public static final int TEXT_LENGTH = 255;
    public static final int URL_LENGTH = 512;

    private Texts() {
    }

    // 외부 원문을 열 길이에 맞춤. 서로게이트 쌍 중간에서 끊기지 않도록 한 글자 앞에서 자름
    public static String limit(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        int end = Character.isHighSurrogate(value.charAt(maxLength - 1)) ? maxLength - 1 : maxLength;
        return value.substring(0, end);
    }

    // 잘린 주소는 깨진 링크라 저장하지 않음
    public static String fitUrl(String value, int maxLength) {
        return value == null || value.length() <= maxLength ? value : null;
    }
}
