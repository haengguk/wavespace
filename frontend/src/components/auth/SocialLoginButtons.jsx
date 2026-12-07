import naverButton from '../../assets/social/NAVER_login_KR/NAVER_login_Light_KR_green_center_H48.png'
import useSocialProviders from '../../hooks/useSocialProviders'
import { socialStartUrl } from '../../utils/socialLogin'
import { GoogleMark, KakaoSymbol } from './SocialMarks'

const BUTTON = 'block h-12 w-full overflow-hidden rounded-lg'

function GoogleButton({ href }) {
    return (
        <a
            href={href}
            className={`${BUTTON} flex items-center justify-center gap-2.5 border border-[var(--social-google-border)] bg-[var(--social-google-fill)] px-3 text-body font-medium text-[var(--social-google-text)] transition-colors hover:bg-[var(--social-google-hover)] active:bg-[var(--social-google-press)]`}
        >
            <GoogleMark />
            구글로 계속하기
        </a>
    )
}

// 네이버 공식 버튼 이미지. 로고·색·문구는 그대로 두고, 좁은 화면에서 비율이 틀어지지 않도록 좌우 여백만 잘라 냄
function NaverButton({ href }) {
    return (
        <a href={href} className={`${BUTTON} transition-[filter] hover:brightness-95 active:brightness-90`}>
            <img src={naverButton} alt="네이버 로그인" className="h-full w-full object-cover" />
        </a>
    )
}

// 카카오 디자인 가이드 수치(노란 바탕, 검정 심볼, 85% 검정 문구)로 직접 그림
function KakaoButton({ href }) {
    return (
        <a
            href={href}
            className={`${BUTTON} flex items-center justify-center gap-2 bg-[var(--social-kakao-fill)] px-3 text-body font-medium text-[var(--social-kakao-text)] transition-[filter] hover:brightness-95 active:brightness-90`}
        >
            <KakaoSymbol />
            카카오 로그인
        </a>
    )
}

const BUTTONS = {
    google: GoogleButton,
    naver: NaverButton,
    kakao: KakaoButton,
}

// 켜진 제공자의 버튼과 "또는" 구분선. 켜진 제공자가 없거나 아직 모르면 아무것도 그리지 않아 이메일 로그인만 남음
export default function SocialLoginButtons({ redirect }) {
    const providers = useSocialProviders()
    if (!providers?.length) return null

    return (
        <>
            <div className="mt-5 flex flex-col gap-2">
                {providers.map((provider) => {
                    const Button = BUTTONS[provider]
                    return <Button key={provider} href={socialStartUrl(provider, { redirect })} />
                })}
            </div>
            <div className="mt-5 flex items-center gap-3 text-sm text-mb-text-2">
                <span className="h-px flex-1 bg-mb-border" />
                또는
                <span className="h-px flex-1 bg-mb-border" />
            </div>
        </>
    )
}
