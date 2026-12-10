import { useId, useRef, useState } from 'react'
import RollingNumber from './RollingNumber'
import StarIcon from './StarIcon'
import { formatRating } from '../../utils/rating'

const FILL_STEP_MS = 25
const MIN_SLOT = 48
const MIN_WHOLE_SLOT = 24
const SLOT_HEIGHT = 44
const SCRUB_THRESHOLD = 6

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// showScore: 별 아래에 점수 문구를 두고 값이 바뀔 때 숫자 드럼으로 굴림
// half=false: 폭이 좁은 카드용으로 별 하나가 라디오 하나인 정수 입력. 표시는 반 별도 그대로
// 터치 기기에서는 좌우로 밀어 반별(0.5점) 미리보기 후 손을 떼면 확정
export default function RatingInput({
    value = 0,
    onChange,
    size = 32,
    disabled = false,
    label = '평점',
    showScore = false,
    half = true,
    emptyClassName = 'fill-transparent text-mb-text-2',
    className = '',
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedBy,
}) {
    const name = useId()
    const [hovered, setHovered] = useState(0)
    const [scrub, setScrub] = useState(null)
    const [popped, setPopped] = useState({ n: 0, tick: 0 })
    const groupRef = useRef(null)
    const scrubRef = useRef({ active: false, moved: false, startX: 0, startY: 0, rating: 0 })
    const suppressChangeRef = useRef(false)
    const shown = scrub?.rating || hovered || value
    // 반쪽 하나, 정수 입력이면 별 하나가 최소 24×44px이 되도록 별 칸 너비 확보
    const slot = Math.max(size + 4, half ? MIN_SLOT : MIN_WHOLE_SLOT)
    const slotHeight = Math.max(size, SLOT_HEIGHT)

    const select = (rating) => {
        if (disabled) return
        setPopped((prev) => ({ n: Math.ceil(rating), tick: prev.tick + 1 }))
        onChange(rating)
    }

    const measurePointer = (clientX) => {
        const rect = groupRef.current?.getBoundingClientRect()
        if (!rect || rect.width <= 0) return null
        const ratio = clamp((clientX - rect.left) / rect.width, 0, 1)
        const steps = half ? 10 : 5
        const minRating = half ? 0.5 : 1
        const rating = clamp(Math.ceil(ratio * steps) / (half ? 2 : 1), minRating, 5)
        const pct = clamp(ratio * 100, 8, 92)
        return { rating, pct }
    }

    const handlePointerDown = (event) => {
        if (disabled || event.pointerType !== 'touch') return
        const measured = measurePointer(event.clientX)
        if (!measured) return
        scrubRef.current = {
            active: true,
            moved: false,
            startX: event.clientX,
            startY: event.clientY,
            rating: measured.rating,
        }
        setScrub(measured)
    }

    const handlePointerMove = (event) => {
        const state = scrubRef.current
        if (!state.active || event.pointerType !== 'touch') return
        const dx = Math.abs(event.clientX - state.startX)
        const dy = Math.abs(event.clientY - state.startY)
        if (!state.moved) {
            if (dy > SCRUB_THRESHOLD && dy > dx) {
                state.active = false
                setScrub(null)
                return
            }
            if (dx >= SCRUB_THRESHOLD) {
                state.moved = true
                event.currentTarget.setPointerCapture?.(event.pointerId)
            }
        }
        if (state.moved) {
            const measured = measurePointer(event.clientX)
            if (measured) {
                state.rating = measured.rating
                setScrub(measured)
            }
        }
    }

    const finishScrub = (commit) => {
        const state = scrubRef.current
        if (!state.active) return
        const shouldCommit = commit && state.moved && state.rating > 0
        const committed = state.rating
        state.active = false
        state.moved = false
        setScrub(null)
        if (shouldCommit) {
            suppressChangeRef.current = true
            window.setTimeout(() => { suppressChangeRef.current = false }, 0)
            select(committed)
        }
    }

    const group = (
        <div
            ref={groupRef}
            role="radiogroup"
            aria-label={label}
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedBy}
            aria-busy={disabled || undefined}
            onPointerLeave={() => setHovered(0)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => finishScrub(true)}
            onPointerCancel={() => finishScrub(false)}
            className={`relative inline-flex touch-pan-y select-none ${showScore ? 'self-start' : className}`}
        >
            {scrub && (
                <span
                    aria-hidden="true"
                    style={{ left: `${scrub.pct}%` }}
                    className="pointer-events-none absolute bottom-full z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-mb-text px-2 py-0.5 text-sm font-semibold tabular-nums text-white"
                >
                    {formatRating(scrub.rating)}점
                </span>
            )}
            {[1, 2, 3, 4, 5].map((n) => (
                <span
                    key={n}
                    style={{ width: slot, height: slotHeight }}
                    className="relative flex items-center justify-center rounded has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-mb-accent"
                >
                    <span
                        key={popped.n === n ? popped.tick : 'idle'}
                        className={popped.n === n && popped.tick > 0 ? 'mb-star-pop' : ''}
                    >
                        <StarIcon
                            fill={Math.min(Math.max(shown - (n - 1), 0), 1)}
                            emptyClassName={emptyClassName}
                            delay={n <= shown && !scrub ? (n - 1) * FILL_STEP_MS : 0}
                            style={{ width: size, height: size }}
                        />
                    </span>
                    {(half ? [n - 0.5, n] : [n]).map((rating, index) => (
                        <label
                            key={rating}
                            onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(rating) }}
                            className={`absolute inset-y-0 ${half ? `w-1/2 ${index === 0 ? 'left-0' : 'right-0'}` : 'inset-x-0'} ${disabled ? 'cursor-wait' : 'cursor-pointer'}`}
                        >
                            <input
                                type="radio"
                                name={name}
                                value={rating}
                                checked={value === rating}
                                disabled={disabled}
                                onChange={() => {
                                    if (suppressChangeRef.current) return
                                    select(rating)
                                }}
                                className="sr-only"
                                aria-label={`${formatRating(rating)}점`}
                            />
                        </label>
                    ))}
                </span>
            ))}
        </div>
    )

    if (!showScore) return group

    return (
        <div className={`inline-flex flex-col ${className}`}>
            {group}
            <p aria-hidden="true" className="mt-1 h-5 text-sm text-mb-text-2">
                {shown > 0 && <span className="mb-fade-in inline-block"><RollingNumber value={formatRating(shown)} />점</span>}
            </p>
        </div>
    )
}
