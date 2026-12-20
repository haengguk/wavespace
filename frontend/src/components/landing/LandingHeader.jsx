import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { glideTo } from '../../utils/glideTo'
import BrandLogo from '../layout/BrandLogo'

const ANCHORS = [
    { id: 'features', label: '기능' },
    { id: 'dig', label: '디깅' },
    { id: 'taste', label: '취향 찾기' },
]

const scrolledNow = () => typeof window !== 'undefined' && window.scrollY > 8

// 랜딩 전용 머리. 맨 위에서는 바탕과 같은 흰색, 내리면 앱 상단 막대와 같은 흰 95% 흐림 + 헤어라인.
// 폭이 좁거나 글자를 키워 한 줄에 안 들어가면 landing.css 컨테이너 규칙으로 단계별 축소
export default function LandingHeader() {
    const [scrolled, setScrolled] = useState(scrolledNow)

    useEffect(() => {
        const onScroll = () => setScrolled(scrolledNow())
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => window.removeEventListener('scroll', onScroll)
    }, [])

    return (
        <header
            data-scrolled={scrolled || undefined}
            className={`lv-head sticky top-0 z-40 border-b transition-[background-color,border-color] duration-200 ${scrolled ? 'mb-glass border-mb-border' : 'border-transparent bg-mb-bg'}`}
        >
            <div className="lv-head-row mx-auto flex h-16 max-w-[1200px] items-center gap-3 px-5 sm:gap-4 md:px-10">
                <Link to="/" className="inline-flex h-11 shrink-0 items-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text">
                    <BrandLogo height={24} className="lv-logo-full" />
                    <BrandLogo height={24} alt="" wordmark={false} className="lv-logo-mark" />
                </Link>
                <nav aria-label="랜딩 바로가기" className="lv-head-anchors mx-auto hidden items-center gap-2 md:flex">
                    {ANCHORS.map((anchor) => (
                        <Link
                            key={anchor.id}
                            to={`#${anchor.id}`}
                            onClick={() => glideTo(anchor.id)}
                            className="inline-flex h-11 items-center rounded-full px-4 text-body font-semibold text-mb-text-2 transition-colors hover:bg-mb-surface-2 hover:text-mb-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                        >
                            {anchor.label}
                        </Link>
                    ))}
                </nav>
                <div className="lv-head-right ml-auto flex shrink-0 items-center gap-1 md:ml-0">
                    <Link
                        to="/login"
                        className="inline-flex h-11 items-center rounded-full px-3 text-body font-semibold text-mb-text transition-colors hover:bg-mb-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text sm:px-3.5"
                    >
                        로그인
                    </Link>
                    <Link
                        to="/signup"
                        className="lv-press lv-head-cta inline-flex h-11 items-center rounded-full bg-mb-accent px-4 text-body font-bold text-mb-accent-ink hover:bg-mb-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text sm:px-5"
                    >
                        <span className="lv-cta-full">무료로 시작하기</span>
                        <span aria-hidden="true" className="lv-cta-short">시작하기</span>
                    </Link>
                </div>
            </div>
        </header>
    )
}
