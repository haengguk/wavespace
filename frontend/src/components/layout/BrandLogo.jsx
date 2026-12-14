import { useEffect, useRef, useState } from 'react'
// 1배 자산은 기본 인라인 한도(4KB) 아래라 첫 번들에 base64로 실리지 않도록 파일로 분리
import wordmark36 from '../../assets/brand/wavespace-wordmark-36.webp?no-inline'
import wordmark72 from '../../assets/brand/wavespace-wordmark-72.webp'
import wordmark108 from '../../assets/brand/wavespace-wordmark-108.webp'
import { SITE_NAME } from '../../brand'

// 좌표는 기본 로고를 높이 108px로 줄였을 때(644×108, 표시 36px의 3배) 기준. 폭과 높이를 넘겨 이미지가 늦게 와도 자리가 밀리지 않음
const SOURCE_WIDTH = 644
const SOURCE_HEIGHT = 108
// 원본 안에서 파형이 끝나고 글자가 시작하기 전의 빈칸 가운데
const WORDMARK_X = 166
const MARK_WIDTH = 156
// 워드마크 자산은 x=166부터 잘라 높이 36·72·108px로 만든 것. 정수 폭을 맞추려 오른쪽에 투명 여백 2단위를 더해 보이는 칸 밖으로 잘림
const WORDMARK_ASSET_WIDTH = 480
const WORDMARK_ASSETS = [
    { src: wordmark36, width: 160 },
    { src: wordmark72, width: 320 },
    { src: wordmark108, width: 480 },
]
// 3배 자산은 로그인 카드 같은 큰 표시에만. 메뉴바는 감춰 둔 다른 크기 로고도 함께 받으므로 2배까지만 두어 한 파일만 받게 함
const LARGE_HEIGHT = 32
// 원본 PNG의 파형 막대를 잰 값. 움직이려면 막대가 따로 있어야 해서 SVG로 다시 그림
const BARS = [
    { x: 0, h: 26 },
    { x: 23, h: 45 },
    { x: 46, h: 71 },
    { x: 70, h: 108 },
    { x: 94, h: 71 },
    { x: 117, h: 45 },
    { x: 140, h: 26 },
]

// busy: 화면 내용을 받는 동안 파형이 새로고침 시작 화면처럼 출렁임. 꺼져도 진행 중인 한 번은 끝까지 마무리.
// wordmark=false면 파형만(좁은 머리용)
export default function BrandLogo({ height = 28, alt = SITE_NAME, busy = false, wordmark = true, className = '' }) {
    const [playing, setPlaying] = useState(false)
    if (busy && !playing) setPlaying(true)
    const svgRef = useRef(null)
    const scale = height / SOURCE_HEIGHT
    const wordmarkWidth = WORDMARK_ASSET_WIDTH * scale
    const assets = height >= LARGE_HEIGHT ? WORDMARK_ASSETS : WORDMARK_ASSETS.slice(0, 2)

    // 받기가 끝나면 막대마다 지금 돌던 한 번만 마저 돌고 멈춤. 다시 바빠지면 무한 반복으로 되돌림
    useEffect(() => {
        if (!playing) return undefined
        const animations = [...(svgRef.current?.querySelectorAll('rect') ?? [])].flatMap((bar) => bar.getAnimations())
        if (busy) {
            animations.forEach((animation) => animation.effect?.updateTiming({ iterations: Infinity }))
            return undefined
        }
        // 움직임 줄이기 설정이면 돌던 애니메이션이 없어 바로 멈춤
        let cancelled = false
        animations.forEach((animation) => {
            const current = animation.effect?.getComputedTiming().currentIteration ?? 0
            animation.effect?.updateTiming({ iterations: current + 1 })
        })
        Promise.all(animations.map((animation) => animation.finished))
            .then(() => { if (!cancelled) setPlaying(false) })
            .catch(() => {})
        return () => { cancelled = true }
    }, [busy, playing])

    return (
        <span
            role={alt ? 'img' : undefined}
            aria-label={alt || undefined}
            className={`flex shrink-0 items-center ${className}`}
            style={{ width: Math.round((wordmark ? SOURCE_WIDTH : MARK_WIDTH) * scale), height }}
        >
            <svg
                viewBox={`0 0 ${MARK_WIDTH} ${SOURCE_HEIGHT}`}
                width={MARK_WIDTH * scale}
                height={height}
                aria-hidden="true"
                className="mb-logo-wave shrink-0"
                ref={svgRef}
                data-playing={playing || undefined}
            >
                {BARS.map((bar) => (
                    <rect key={bar.x} x={bar.x} y={(SOURCE_HEIGHT - bar.h) / 2} width="16" height={bar.h} rx="8" style={{ fill: 'var(--mb-logo)' }} />
                ))}
            </svg>
            {wordmark && (
                <span aria-hidden="true" className="block h-full overflow-hidden" style={{ marginLeft: (WORDMARK_X - MARK_WIDTH) * scale }}>
                    <img
                        src={wordmark72}
                        srcSet={assets.map((asset) => `${asset.src} ${asset.width}w`).join(', ')}
                        sizes={`${wordmarkWidth}px`}
                        alt=""
                        width={Math.round(wordmarkWidth)}
                        height={height}
                        decoding="async"
                        className="block max-w-none"
                        style={{ width: wordmarkWidth, filter: 'var(--mb-logo-filter, none)' }}
                    />
                </span>
            )}
        </span>
    )
}
