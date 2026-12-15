import { useEffect, useState } from 'react'
import naverButton from '../../assets/social/NAVER_login_KR/NAVER_login_Light_KR_green_center_H48.png'
import useSocialProviders from '../../hooks/useSocialProviders'
import { socialStartUrl } from '../../utils/socialLogin'
import { Skeleton } from '../ui'
import { GoogleMark, KakaoSymbol } from './SocialMarks'

// 모서리는 카카오 가이드의 12px에 맞추고 회색 면 입력칸과 같은 값으로 통일
const BUTTON = 'block h-12 w-full overflow-hidden rounded-xl'

// 구글 공식 Neutral 테마(채우기 #F2F2F2, 테두리 없음). 문구는 네이버·카카오와 같은 '… 로그인' 꼴로 현지화
function GoogleButton({ href }) {
    return (
        <a
            href={href}
            className={`${BUTTON} flex items-center justify-center gap-2.5 bg-[var(--social-google-fill)] px-3 text-body font-medium text-[var(--social-google-text)] transition-colors hover:bg-[var(--social-google-hover)] active:bg-[var(--social-google-press)]`}
        >
            <GoogleMark />
            구글 로그인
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

// 카카오 디자인 가이드 수치(노란 바탕, 검정 심볼, 85% 검정 문구, 12px 모서리)로 직접 그림. 문구는 가이드가 정한 '카카오 로그인'만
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

// 지난 방문에서 본 제공자 수. 처음이면 지원하는 제공자 모두가 켜진 것으로 보고 자리 확보
const COUNT_KEY = 'wavespace_social_provider_count'

const readCount = () => {
    try {
        const stored = localStorage.getItem(COUNT_KEY)
        const count = stored === null ? NaN : Number(stored)
        return Number.isInteger(count) && count >= 0 ? count : Object.keys(BUTTONS).length
    } catch {
        return Object.keys(BUTTONS).length
    }
}

function Divider() {
    return (
        <div className="mt-5 flex items-center gap-3 text-sm text-mb-text-2">
            <span className="h-px flex-1 bg-mb-border" />
            또는
            <span className="h-px flex-1 bg-mb-border" />
        </div>
    )
}

// 켜진 제공자의 버튼과 "또는" 구분선. 켜진 제공자가 없으면 아무것도 그리지 않아 이메일 로그인만 남음.
// 목록을 받는 동안에는 같은 높이의 자리를 먼저 잡아 아래 입력칸이 뒤늦게 밀려 내려가지 않도록 방지.
// note는 단추 위 안내 한 줄(가입 화면). 단추가 없으면 함께 빠짐
export default function SocialLoginButtons({ redirect, note }) {
    const providers = useSocialProviders()
    const [expected] = useState(readCount)

    useEffect(() => {
        if (!providers) return
        try {
            localStorage.setItem(COUNT_KEY, String(providers.length))
        } catch {
            // 저장하지 못하면 다음 방문도 기본 자리로 시작
        }
    }, [providers])

    const noteLine = note ? <p className="mt-2 text-sm text-mb-text-2">{note}</p> : null
    const listClass = `${note ? 'mt-4' : 'mt-5'} flex flex-col gap-2`

    if (!providers) {
        if (!expected) return null
        return (
            <div aria-hidden="true">
                {noteLine}
                <div className={listClass}>
                    {Array.from({ length: expected }, (_, index) => (
                        <Skeleton key={index} height={48} borderRadius={12} inline containerClassName="flex" />
                    ))}
                </div>
                <Divider />
            </div>
        )
    }
    if (!providers.length) return null

    return (
        <>
            {noteLine}
            <div className={listClass}>
                {providers.map((provider) => {
                    const Button = BUTTONS[provider]
                    return <Button key={provider} href={socialStartUrl(provider, { redirect })} />
                })}
            </div>
            <Divider />
        </>
    )
}
