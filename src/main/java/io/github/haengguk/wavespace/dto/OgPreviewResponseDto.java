package io.github.haengguk.wavespace.dto;

// 링크 미리보기용 문구. image는 없을 수 있고, path는 프론트의 정식 경로
public record OgPreviewResponseDto(String title, String description, String image, String path) {
}
