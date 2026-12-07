package io.github.haengguk.wavespace.services.catalog;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class ImageLicensePolicyTests {

    @ParameterizedTest
    @ValueSource(strings = {"CC0", "CC0 1.0", "Public domain", "PD-old-70", "PD", "CC BY 4.0", "CC BY 2.0",
            "CC BY-SA 4.0", "CC BY-SA 3.0", "CC BY-SA 3.0 de", "CC BY-SA 3.0 IGO", "CC-BY-SA-4.0", "cc by-sa 2.5"})
    void 허용_목록의_라이선스는_통과한다(String license) {
        assertThat(ImageLicensePolicy.isAllowed(license)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"CC BY-NC 4.0", "CC BY-NC-SA 3.0", "CC BY-ND 2.0", "CC BY-NC-ND 4.0", "GFDL",
            "Fair use", "All rights reserved", "Copyrighted free use", "Attribution", "CC BY-SA 4.0 and GFDL"})
    void 허용_목록_밖의_라이선스는_거절한다(String license) {
        assertThat(ImageLicensePolicy.isAllowed(license)).isFalse();
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"  "})
    void 라이선스_정보가_없으면_거절한다(String license) {
        assertThat(ImageLicensePolicy.isAllowed(license)).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"CC BY 4.0", "CC BY-SA 3.0"})
    void CC_BY_계열은_저작자_표시가_필요하다(String license) {
        assertThat(ImageLicensePolicy.requiresAttribution(license)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"CC0 1.0", "Public domain", "PD-old"})
    void CC0와_퍼블릭_도메인은_저작자_표시가_필요하지_않다(String license) {
        assertThat(ImageLicensePolicy.requiresAttribution(license)).isFalse();
    }
}
