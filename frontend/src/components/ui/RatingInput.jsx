import { useId, useLayoutEffect, useRef, useState } from 'react'
import RollingNumber from './RollingNumber'
import StarIcon from './StarIcon'
import { formatRating } from '../../utils/rating'

const FILL_STEP_MS = 25
const MIN_SLOT = 48
const MIN_COMPACT_SLOT = 24
const SLOT_HEIGHT = 44
const SCRUB_THRESHOLD = 6
// 마우스는 올리면 미리보기가 되므로 밀어서 고르기는 손가락과 펜만
const SCRUB_POINTERS = ['touch', 'pen']
// 네이티브 라디오와 같은 방향
const ARROW_STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// showScore: 별 아래에 점수 문구를 두고 값이 바뀔 때 숫자 드럼으로 굴림
// renderScore(shown): 점수 자리를 쓰는 쪽에서 그림. 올리거나 미는 동안의 미리보기 값도 받아 별과 숫자가 함께 바뀜. 배치는 className이 정함
// compact: 반쪽이 손가락으로 누르기에 좁은 카드용. 마우스는 반쪽을 그대로 누르고, 손가락과 펜은 톡 누르면 1점 단위, 밀면 0.5점 단위
// 손가락이나 펜으로 좌우로 밀면 반별(0.5점)씩 미리보기, 떼면 확정
// confirmKeys: 고르는 즉시 저장하는 곳용. 방향키는 미리보기만 바꾸고 Enter·Space 또는 초점이 나갈 때 onChange 한 번, Esc는 취소.
//   onDraftChange로 미리보기 값(없으면 null) 전달. commitOnBlur=false면 초점이 나갈 때 저장 없이 취소
// busy: 저장 중 입력 무시. 초점을 잃지 않도록 disabled와 달리 라디오는 그대로 둠
export default function RatingInput({
    value = 0,
    onChange,
    size = 32,
    disabled = false,
    busy = false,
    confirmKeys = false,
    commitOnBlur = true,
    onDraftChange,
    label = '별점',
    showScore = false,
    renderScore,
    compact = false,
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
    const pressRef = useRef(null)
    const [draft, setDraft] = useState(null)
    const locked = disabled || busy
    const picked = draft ?? value
    const shown = scrub?.rating || hovered || picked
    // 반쪽 하나, compact면 별 하나가 최소 24×44px이 되도록 별 칸 너비 확보
    const slot = Math.max(size + 4, compact ? MIN_COMPACT_SLOT : MIN_SLOT)
    const slotHeight = Math.max(size, SLOT_HEIGHT)

    const changeDraft = (next) => {
        setDraft(next)
        onDraftChange?.(next)
    }

    const select = (rating) => {
        if (locked) return
        setPopped((prev) => ({ n: Math.ceil(rating), tick: prev.tick + 1 }))
        onChange(rating)
    }

    // 별 묶음 안의 초점은 고른 점수를 따라감. 취소하거나 저장에 실패해 값이 되돌아올 때도 같음
    useLayoutEffect(() => {
        const group = groupRef.current
        if (!confirmKeys || !picked || !group?.contains(document.activeElement)) return
        group.querySelector(`input[value="${picked}"]`)?.focus()
    }, [confirmKeys, picked])

    const commitDraft = () => {
        const next = draft
        changeDraft(null)
        if (next !== value) select(next)
    }

    const handleKeyDown = (event) => {
        if (!confirmKeys || event.ctrlKey || event.metaKey || event.altKey) return
        const step = ARROW_STEP[event.key]
        if (step) {
            event.preventDefault()
            if (locked) return
            const ratings = Array.from(groupRef.current.querySelectorAll('input'), (input) => Number(input.value))
            const index = ratings.indexOf(picked)
            changeDraft(ratings[index < 0 ? (step > 0 ? 0 : ratings.length - 1) : (index + step + ratings.length) % ratings.length])
            return
        }
        if (draft === null) return
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            commitDraft()
        } else if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            changeDraft(null)
        }
    }

    const handleBlur = (event) => {
        if (draft === null || groupRef.current?.contains(event.relatedTarget)) return
        // 다른 창으로 옮긴 때는 초점 요소가 그대로라 고르던 값 유지
        if (groupRef.current?.contains(document.activeElement)) return
        if (commitOnBlur) commitDraft()
        else changeDraft(null)
    }

    const measurePointer = (clientX) => {
        const rect = groupRef.current?.getBoundingClientRect()
        if (!rect || rect.width <= 0) return null
        const ratio = clamp((clientX - rect.left) / rect.width, 0, 1)
        const rating = clamp(Math.ceil(ratio * 10) / 2, 0.5, 5)
        const pct = clamp(ratio * 100, 8, 92)
        return { rating, pct }
    }

    const handlePointerDown = (event) => {
        // 누르는 순간 초점이 먼저 빠져 미리보기와 누른 값이 두 번 저장되는 일 방지
        if (draft !== null) changeDraft(null)
        pressRef.current = null
        if (locked || !SCRUB_POINTERS.includes(event.pointerType)) return
        if (compact) pressRef.current = { moved: false }
        const measured = measurePointer(event.clientX)
        if (!measured) return
        if (compact) measured.rating = Math.ceil(measured.rating)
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
        if (!state.active || !SCRUB_POINTERS.includes(event.pointerType)) return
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
                if (pressRef.current) pressRef.current.moved = true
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

    // 별의 왼쪽 반쪽을 톡 눌러도 별 하나로 저장. 라디오를 직접 누르는 낭독기와 키보드는 반 별 그대로
    const handleTap = (event, whole) => {
        const press = pressRef.current
        if (!press || event.target !== event.currentTarget) return
        event.preventDefault()
        pressRef.current = null
        if (!press.moved && whole !== value) select(whole)
    }

    const group = (
        <div
            ref={groupRef}
            role="radiogroup"
            aria-label={label}
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedBy}
            aria-busy={locked || undefined}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            onPointerLeave={() => setHovered(0)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => finishScrub(true)}
            onPointerCancel={() => finishScrub(false)}
            className={`relative inline-flex touch-pan-y select-none ${showScore ? 'self-start' : renderScore ? '' : className}`}
        >
            {scrub && (
                <span
                    aria-hidden="true"
                    style={{ left: `${scrub.pct}%` }}
                    className="pointer-events-none absolute bottom-full z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-mb-head-btn px-2 py-0.5 text-sm font-semibold tabular-nums text-mb-head-btn-ink"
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
                    {[n - 0.5, n].map((rating, index) => (
                        <label
                            key={rating}
                            onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(rating) }}
                            onClick={compact ? (event) => handleTap(event, n) : undefined}
                            className={`absolute inset-y-0 w-1/2 ${index === 0 ? 'left-0' : 'right-0'} ${locked ? 'cursor-wait' : 'cursor-pointer'}`}
                        >
                            <input
                                type="radio"
                                name={name}
                                value={rating}
                                checked={picked === rating}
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

    if (renderScore) return <div className={className}>{group}{renderScore(shown)}</div>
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
