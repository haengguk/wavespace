package io.github.haengguk.wavespace.models;

// EXTERNAL은 외부 API를 부르는 작업, GENERATE는 외부 호출 없이 DB로 사용자용 데이터를 만드는 작업
public enum JobGroup {
    EXTERNAL,
    GENERATE,
    CLEANUP
}
