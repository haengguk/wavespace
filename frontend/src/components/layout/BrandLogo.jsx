import { useEffect, useRef, useState } from 'react'
import logoUrl from '../../assets/brand/wavespace-logo.png'
import { SITE_NAME } from '../../brand'

// 원본 644×108(표시 높이 36px의 3배). 폭과 높이를 넘겨 이미지가 늦게 와도 자리가 밀리지 않음
const SOURCE_WIDTH = 644
const SOURCE_HEIGHT = 108
// 원본 안에서 파형이 끝나고 글자가 시작하기 전의 빈칸 가운데
const WORDMARK_X = 166
const MARK_WIDTH = 156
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

// busy: 화면 내용을 받는 동안 파형이 새로고침 시작 화면처럼 출렁임. 꺼져도 진행 중인 한 번은 끝까지 마무리
export default function BrandLogo({ height = 28, alt = SITE_NAME, busy = false, className = '' }) {
    const [playing, setPlaying] = useState(false)
    if (busy && !playing) setPlaying(true)
    const svgRef = useRef(null)
    const scale = height / SOURCE_HEIGHT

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
            style={{ width: Math.round(SOURCE_WIDTH * scale), height }}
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
            <span aria-hidden="true" className="block h-full overflow-hidden" style={{ marginLeft: (WORDMARK_X - MARK_WIDTH) * scale }}>
                <img
                    src={logoUrl}
                    alt=""
                    width={Math.round(SOURCE_WIDTH * scale)}
                    height={height}
                    decoding="async"
                    className="block max-w-none"
                    style={{ marginLeft: -WORDMARK_X * scale }}
                />
            </span>
        </span>
    )
}
