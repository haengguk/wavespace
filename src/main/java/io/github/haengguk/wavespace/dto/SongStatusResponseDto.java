package io.github.haengguk.wavespace.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class SongStatusResponseDto {
    private boolean liked;
    private boolean listenLater;
    private boolean reviewed;
    private ReviewResponseDto myReview;
    // 내가 이 곡을 들은 기록의 수와 마지막 날짜. 기록이 없으면 0과 null
    private long listenCount;
    private LocalDate lastListenedOn;

    public static SongStatusResponseDto anonymous() {
        return new SongStatusResponseDto(false, false, false, null, 0, null);
    }
}
