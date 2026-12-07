package io.github.haengguk.wavespace.services.catalog;

import java.util.Locale;
import java.util.regex.Pattern;

// 사진으로 쓸 수 있는 라이선스 허용 목록. CC0, 퍼블릭 도메인, CC BY, CC BY-SA(버전 무관)만 통과한다.
public final class ImageLicensePolicy {

    private static final Pattern CC0 = Pattern.compile("^CC0([ -]\\d(\\.\\d)?)?( .*)?$");
    // 버전과 국가·기관 표기(예: 3.0 DE, 3.0 IGO)까지 허용하고 NC·ND 같은 조건이 붙으면 걸러진다.
    private static final Pattern CC_BY = Pattern.compile("^CC[ -]BY(-SA)?([ -]\\d(\\.\\d)?)?( [A-Z]{2,4})?$");
    private static final Pattern PUBLIC_DOMAIN = Pattern.compile("^(PUBLIC DOMAIN.*|PD([ -].*)?)$");

    private ImageLicensePolicy() {
    }

    public static boolean isAllowed(String licenseShortName) {
        if (licenseShortName == null || licenseShortName.isBlank()) {
            return false;
        }
        String normalized = licenseShortName.trim().toUpperCase(Locale.ROOT);
        return CC0.matcher(normalized).matches()
                || CC_BY.matcher(normalized).matches()
                || PUBLIC_DOMAIN.matcher(normalized).matches();
    }

    // 저작자 표시가 조건인 라이선스. 작성자를 알 수 없으면 크레딧을 완성할 수 없다.
    public static boolean requiresAttribution(String licenseShortName) {
        return licenseShortName != null
                && licenseShortName.trim().toUpperCase(Locale.ROOT).startsWith("CC")
                && !CC0.matcher(licenseShortName.trim().toUpperCase(Locale.ROOT)).matches();
    }

    // 허용 목록 밖이거나, 저작자 표시가 조건인데 작성자를 알 수 없으면 쓰지 않음
    public static boolean isUsable(String licenseShortName, String author) {
        if (!isAllowed(licenseShortName)) {
            return false;
        }
        return !requiresAttribution(licenseShortName) || (author != null && !author.isBlank());
    }
}
