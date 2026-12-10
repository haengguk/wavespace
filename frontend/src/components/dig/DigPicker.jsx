import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { DIG_FAMILIARITY_ITEMS } from '../../api/dig'
import { genreOptions } from '../../utils/filterOptions'
import { SegmentedControl, Skeleton } from '../ui'

const MODE_ITEMS = [
    { key: 'taste', label: '내 취향' },
    { key: 'pick', label: '직접 고르기' },
]

// 친숙도는 Wavespace에 남긴 기록만 보므로 "처음 듣는 곡"처럼 단정하지 않음
const FAMILIARITY_HINTS = {
    FAMILIAR: '평가하거나 담은 아티스트의 다른 곡과 인기곡 위주로 고릅니다.',
    NEW: '평가하거나 담은 적 없는 아티스트의 곡만 고릅니다.',
}

const GENRE_COMMIT_DELAY_MS = 400

// 하나만 고르는 칩 묶음. 방향키로 옮기면 바로 선택(SegmentedControl과 같은 radiogroup 규칙). 눌림 영역은 가상 요소로 44px.
// 가상 요소는 1px 테두리 안쪽(34px) 기준이라 위아래 5px씩 확장. 좁은 화면의 위아래 4px 안쪽 여백과 맞물려 가로 스크롤에도 잘리지 않음.
// 좁은 화면은 [디깅 시작]이 첫 화면에 들도록 가로로 넘기는 한 줄, 넓은 화면은 줄바꿈으로 전부.
// 칩마다 세션을 다시 받으므로 방향키 선택은 표시만 즉시, 반영은 멈추거나 누르거나 묶음을 벗어날 때 한 번
function GenreChips({ options, value, onChange }) {
    const listRef = useRef(null)
    const refs = useRef([])
    // 아직 주소에 반영하지 않은 선택. committed는 반영을 요청하고 주소가 따라오길 기다리는 중(주소 갱신은 전환이라 한 박자 늦음)
    const [draft, setDraft] = useState(null)
    const [prevValue, setPrevValue] = useState(value)
    if (value !== prevValue) {
        setPrevValue(value)
        if (draft?.committed) setDraft(null)
    }
    const shown = draft ? draft.value : value
    const activeIndex = Math.max(0, options.findIndex((option) => option.value === shown))
    const initialIndexRef = useRef(activeIndex)

    const commit = (next) => {
        if (next === value) {
            setDraft(null)
            return
        }
        setDraft({ value: next, committed: true })
        onChange(next)
    }
    const commitDraft = useEffectEvent(() => {
        if (draft && !draft.committed) commit(draft.value)
    })

    useEffect(() => {
        if (!draft || draft.committed) return undefined
        const timer = window.setTimeout(() => commitDraft(), GENRE_COMMIT_DELAY_MS)
        return () => window.clearTimeout(timer)
    }, [draft])

    // 주소로 들어와 뒤쪽 장르가 골라져 있으면 한 줄 안에서 그 칩이 보이도록 처음 한 번만 가로 위치 맞춤
    useLayoutEffect(() => {
        const list = listRef.current
        const chip = refs.current[initialIndexRef.current]
        if (!list || !chip || list.scrollWidth <= list.clientWidth) return
        list.scrollLeft = chip.offsetLeft - list.offsetLeft - 16
    }, [])

    const handleKeyDown = (event, index) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
        if (!step) return
        event.preventDefault()
        const next = (index + step + options.length) % options.length
        setDraft({ value: options[next].value, committed: false })
        refs.current[next]?.focus()
    }

    return (
        <div
            ref={listRef}
            role="radiogroup"
            aria-label="장르"
            onBlur={(event) => {
                if (draft && !draft.committed && !event.currentTarget.contains(event.relatedTarget)) commit(draft.value)
            }}
            className="mb-scrollbar-none -mx-4 flex gap-x-1.5 gap-y-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0"
        >
            {options.map((option, index) => {
                const on = index === activeIndex
                return (
                    <button
                        key={option.value || 'all'}
                        ref={(node) => { refs.current[index] = node }}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        tabIndex={on ? 0 : -1}
                        onClick={() => commit(option.value)}
                        onKeyDown={(event) => handleKeyDown(event, index)}
                        className={`mb-chip mb-tap relative h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] ${on ? 'border-transparent bg-mb-accent-soft text-mb-accent-text' : 'border-mb-border/80 bg-mb-surface text-mb-text-2 hover:text-mb-text'}`}
                    >
                        {option.label}
                    </button>
                )
            })}
        </div>
    )
}

function GenreChipsPending({ failed, onRetry }) {
    if (failed) {
        return (
            <p className="text-sm text-mb-text-2">
                장르 목록을 불러오지 못했습니다.{' '}
                <button type="button" onClick={onRetry} className="font-semibold text-mb-accent-text underline underline-offset-2">
                    다시 시도
                </button>
            </p>
        )
    }
    return (
        <div aria-busy="true" className="flex gap-x-1.5 gap-y-2 overflow-hidden py-1 sm:flex-wrap sm:py-0">
            {[52, 64, 48, 76, 56, 92].map((width, index) => (
                <Skeleton key={index} height={36} width={width} borderRadius={9999} />
            ))}
        </div>
    )
}

// 시작 전 고르는 세션 종류. 값은 주소에 두어 새로고침해도 유지
export default function DigPicker({ genre, familiarity, genres, onChange }) {
    const picking = Boolean(familiarity)
    // 내 취향으로 갔다 돌아와도 마지막으로 고른 장르·친숙도를 이어 씀
    const lastPickRef = useRef({ genre: '', familiarity: 'NEW' })

    const changeMode = (mode) => {
        if (mode === 'taste') {
            if (picking) lastPickRef.current = { genre, familiarity }
            onChange({ genre: '', familiarity: '' })
        } else if (!picking) {
            onChange(lastPickRef.current)
        }
    }

    return (
        <div>
            <SegmentedControl
                label="디깅 방식"
                items={MODE_ITEMS}
                value={picking ? 'pick' : 'taste'}
                onChange={changeMode}
                className="w-full"
            />
            {picking && (
                <div className="mt-5 space-y-5">
                    <div>
                        <p className="mb-1 text-sm font-semibold text-mb-text sm:mb-2">장르</p>
                        {genres.state === 'ready'
                            ? <GenreChips options={genreOptions(genres.data)} value={genre} onChange={(next) => onChange({ genre: next, familiarity })} />
                            : <GenreChipsPending failed={genres.state === 'error'} onRetry={genres.retry} />}
                    </div>
                    <div>
                        <p className="mb-2 text-sm font-semibold text-mb-text">친숙도</p>
                        <SegmentedControl
                            label="친숙도"
                            items={DIG_FAMILIARITY_ITEMS}
                            value={familiarity}
                            onChange={(next) => onChange({ genre, familiarity: next })}
                            className="w-full"
                        />
                        <p className="mt-2 text-sm text-mb-text-2">{FAMILIARITY_HINTS[familiarity]}</p>
                    </div>
                </div>
            )}
        </div>
    )
}
