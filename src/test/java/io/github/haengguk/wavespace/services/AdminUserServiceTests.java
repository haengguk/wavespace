package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.repositories.AdminUserRepository.Search;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.SearchKind;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AdminUserServiceTests {

    @Test
    void 이메일은_앞_두_글자와_도메인만_남긴다() {
        assertThat(AdminUserService.maskEmail("fan@mail.test")).isEqualTo("fa***@mail.test");
        // 앞부분이 2글자 이하면 1글자만
        assertThat(AdminUserService.maskEmail("ab@example.com")).isEqualTo("a***@example.com");
        assertThat(AdminUserService.maskEmail("a@example.com")).isEqualTo("a***@example.com");
        assertThat(AdminUserService.maskEmail("가나다@example.com")).isEqualTo("가나***@example.com");
        assertThat(AdminUserService.maskEmail(null)).isNull();
    }

    @Test
    void 검색어는_이메일_회원_번호_아이디로_나뉜다() {
        assertThat(AdminUserService.parseSearch(null)).isEqualTo(Search.NONE);
        assertThat(AdminUserService.parseSearch("   ")).isEqualTo(Search.NONE);
        assertThat(AdminUserService.parseSearch(" Fan@Mail.test "))
                .isEqualTo(new Search(SearchKind.EMAIL, "fan@mail.test", null));
        assertThat(AdminUserService.parseSearch("#42")).isEqualTo(new Search(SearchKind.ID, null, 42L));
        assertThat(AdminUserService.parseSearch("42")).isEqualTo(new Search(SearchKind.ID, null, 42L));
        // long 범위를 넘으면 어떤 회원과도 맞지 않는 번호
        assertThat(AdminUserService.parseSearch("#99999999999999999999"))
                .isEqualTo(new Search(SearchKind.ID, null, -1L));
        assertThat(AdminUserService.parseSearch("Wave_42"))
                .isEqualTo(new Search(SearchKind.NAME, "wave_42", null));
        assertThat(AdminUserService.parseSearch("#wave")).isEqualTo(new Search(SearchKind.NAME, "#wave", null));
    }
}
