import googleG from '../../assets/social/google-g.svg'
import naverIcon from '../../assets/social/NAVER_login_KR/NAVER_login_Light_KR_green_icon_H48.png'

// 구글 공식 버튼 파일에서 버튼 바탕과 테두리만 뺀 로고. 바탕째 쓰면 회색 버튼 위에 흰 네모가 비침.
// 로고의 색·모양·비율은 브랜드 가이드에 따라 바꾸지 않음
export function GoogleMark({ size = 20 }) {
    return <img src={googleG} alt="" width={size} height={size} className="shrink-0" aria-hidden="true" />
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
