package io.github.haengguk.wavespace.services.catalog;

import java.time.Duration;
import java.util.function.BooleanSupplier;
import java.util.function.Supplier;

// 이어지는 iTunes 배치 호출의 진행 방식. 둘 다 도중에 바뀔 수 있어 값 대신 묻는 함수로 전달.
// interval은 기본보다 넓힐 호출 간격, mayCall이 거짓이면 그 호출부터 시작하지 않음
record ItunesPace(Supplier<Duration> interval, BooleanSupplier mayCall) {

    static ItunesPace every(Supplier<Duration> interval) {
        return new ItunesPace(interval, () -> true);
    }

    static ItunesPace until(BooleanSupplier mayCall) {
        return new ItunesPace(() -> Duration.ZERO, mayCall);
    }
}
