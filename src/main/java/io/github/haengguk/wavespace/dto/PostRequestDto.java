package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PostRequestDto {

    @NotBlank(message = "제목을 입력해주세요.")
    @Size(max = 255, message = "제목은 255자 이내로 입력해주세요.")
    private String title;

    @NotBlank(message = "내용을 입력해주세요.")
    @Size(max = 10_000, message = "내용은 10,000자 이내로 입력해주세요.")
    private String content;

    // 글에 첨부할 곡 정보. 곡 없이 쓰는 글이면 모두 비움
    private Long songId; // 이미 저장된 곡이면 사용하는 내부 ID
    private Long itunesTrackId; // 검색 결과에서 받은 iTunes 곡 ID
    private String songTitle;
    private String songArtist;
    private String songImageUrl;
    private String previewUrl;
    // 수정 전용. 곡은 itunesTrackId를 보내면 교체, 이 값이 true면 빼기, 둘 다 없으면 그대로 유지
    private boolean removeSong;
    // 작성 전용. 관리자만 켤 수 있고, 이미 올린 글은 /api/admin/posts/{id}/notice로 변경
    private boolean notice;
}
