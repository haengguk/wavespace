import googleSquare from '../../assets/social/google-signin-assets/Android + Web/SVG/Light/Theme=Light, Show text=No, Shape=Square, Platform=Android+Web.svg'
import naverIcon from '../../assets/social/NAVER_login_KR/NAVER_login_Light_KR_green_icon_H48.png'

// 공식 자산은 40px 버튼 안에 20px 로고가 들어 있는 모양이라, 버튼 바탕을 잘라 내고 로고 영역(가운데 20px)만 보임
export function GoogleMark({ size = 20 }) {
    return (
        <span className="relative block shrink-0 overflow-hidden" style={{ width: size, height: size }} aria-hidden="true">
            <img
                src={googleSquare}
                alt=""
                className="absolute max-w-none"
                style={{ width: size * 2, height: size * 2, left: -size / 2, top: -size / 2 }}
            />
        </span>
    )
}

export function NaverMark({ size = 24 }) {
    return <img src={naverIcon} alt="" width={size} height={size} className="shrink-0" aria-hidden="true" />
}

// 카카오 디자인 가이드의 말풍선 심볼. 노란 바탕 위에서만 쓰는 검정 심볼이라 단독 표시에는 노란 원판을 깔아 줌
export function KakaoSymbol({ size = 18 }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden="true" focusable="false">
            <path
                fill="var(--social-kakao-symbol)"
                d="M12 3C6.48 3 2 6.47 2 10.75c0 2.75 1.85 5.16 4.63 6.54l-.94 3.45c-.08.3.26.54.52.37l4.12-2.72c.55.07 1.11.11 1.67.11 5.52 0 10-3.47 10-7.75S17.52 3 12 3z"
            />
        </svg>
    )
}

export function KakaoMark({ size = 24 }) {
    return (
        <span
            className="flex shrink-0 items-center justify-center rounded-full bg-[var(--social-kakao-fill)]"
            style={{ width: size, height: size }}
            aria-hidden="true"
        >
            <KakaoSymbol size={Math.round(size * 0.6)} />
        </span>
    )
}

const MARKS = {
    google: GoogleMark,
    naver: NaverMark,
    kakao: KakaoMark,
}

export function ProviderMark({ provider, size }) {
    const Mark = MARKS[provider]
    return Mark ? <Mark size={size} /> : null
}
