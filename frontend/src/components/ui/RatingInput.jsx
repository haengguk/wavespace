import { useId, useState } from 'react'
import RollingNumber from './RollingNumber'
import StarIcon from './StarIcon'
import { formatRating } from '../../utils/rating'

const FILL_STEP_MS = 25
const MIN_SLOT = 48
const MIN_WHOLE_SLOT = 24
const SLOT_HEIGHT = 44

// showScore: 별 아래에 점수 문구를 두고 값이 바뀔 때 숫자 드럼으로 굴린다
// half=false: 폭이 좁은 카드용으로 별 하나가 라디오 하나인 정수 입력. 표시는 반 별도 그대로
export default function RatingInput({ value = 0, onChange, size = 32, disabled = false, label = '평점', showScore = false, half = true, className = '' }) {
    const name = useId()
    const [hovered, setHovered] = useState(0)
    const [popped, setPopped] = useState({ n: 0, tick: 0 })
    const shown = hovered || value
    // 반쪽 하나, 정수 입력이면 별 하나가 최소 24×44px이 되도록 별 칸 너비 확보
    const slot = Math.max(size + 4, half ? MIN_SLOT : MIN_WHOLE_SLOT)
    const slotHeight = Math.max(size, SLOT_HEIGHT)

    const select = (rating) => {
        if (disabled) return
        setPopped((prev) => ({ n: Math.ceil(rating), tick: prev.tick + 1 }))
        onChange(rating)
    }

    const group = (
        <div
            role="radiogroup"
            aria-label={label}
            aria-busy={disabled || undefined}
            onPointerLeave={() => setHovered(0)}
            className={`inline-flex ${showScore ? 'self-start' : className}`}
        >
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
                            emptyClassName="fill-transparent text-mb-text-2"
                            delay={n <= shown ? (n - 1) * FILL_STEP_MS : 0}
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
                                onChange={() => select(rating)}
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
