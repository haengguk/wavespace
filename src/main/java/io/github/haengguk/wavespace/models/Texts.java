package io.github.haengguk.wavespace.models;

final class Texts {

    private Texts() {
    }

    // 외부 원문을 열 길이에 맞춤. 서로게이트 쌍 중간에서 끊기지 않도록 한 글자 앞에서 자름
    static String limit(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        int end = Character.isHighSurrogate(value.charAt(maxLength - 1)) ? maxLength - 1 : maxLength;
        return value.substring(0, end);
    }
}
