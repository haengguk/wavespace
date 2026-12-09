package io.github.haengguk.wavespace.dto;

// 댓글 행을 잠근 트랜잭션 안에서 확정된 값. 다른 사용자의 동시 좋아요까지 반영된 개수
public record PostCommentLikeResponseDto(boolean liked, int likeCount) {
}
