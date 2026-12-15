package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PostCommentRequestDto {

    private Long postId;

    @NotBlank(message = "내용을 입력해주세요.")
    @Size(max = 255, message = "댓글은 255자 이내로 입력해주세요.")
    private String comment;

}
