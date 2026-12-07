package io.github.haengguk.wavespace.models;

// 리뷰 대상 종류. 리스트·들은 기록 등이 함께 쓰는 음악 대상(ReviewTargetType)과 분리.
// 값이 늘면 default 없는 switch가 컴파일 오류로 처리 안 된 곳을 알림
public enum ReviewSubjectType {
    SONG,
    ALBUM,
    ARTIST
}
