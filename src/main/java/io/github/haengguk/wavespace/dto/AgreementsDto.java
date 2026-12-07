package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.AssertTrue;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AgreementsDto {

    @AssertTrue(message = "이용약관에 동의해주세요.")
    private boolean terms;

    @AssertTrue(message = "개인정보 수집·이용에 동의해주세요.")
    private boolean privacy;

    @AssertTrue(message = "만 14세 이상만 가입할 수 있습니다.")
    private boolean age14;
}
