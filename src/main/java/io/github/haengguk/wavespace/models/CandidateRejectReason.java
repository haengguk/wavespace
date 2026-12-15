package io.github.haengguk.wavespace.models;

// 후보를 등록하지 않은 이유. 규칙을 고칠 때 어느 기준에 걸렸는지 보기 위한 값
public enum CandidateRejectReason {
    // 노래방, 운동, 어린이, 코미디, 낭독
    GENRE,
    // 잡음을 뜻하는 이름
    NAME,
    // 들을 수 있는 곡이 모자람. 시간이 지나면 다시 확인
    TOO_FEW_SONGS,
    // 연속으로 조회 응답에 없음
    NOT_FOUND
}
