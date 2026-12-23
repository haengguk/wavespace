package io.github.haengguk.wavespace.repositories;

// total은 탈퇴한 회원까지, live는 이름을 보일 수 있는 회원만
public record RaterCount(long total, long live) {

    public long withdrawn() {
        return total - live;
    }
}
