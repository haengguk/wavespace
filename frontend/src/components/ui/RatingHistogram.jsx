import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Star } from 'lucide-react'
import { RATING_VALUES, distributionCounts, formatRating } from '../../utils/rating'

const TIP_PADDING = 16
const TIP_GAP = 4
// 한두 명뿐인 분포가 꽉 찬 막대로 보이지 않도록 막대 높이의 기준은 최소 5명
const SCALE_MIN = 5
// 마우스를 올린 막대만 또렷하게. 누를 수 있는 막대끼리만, 마우스가 있는 기기에서만
const HOVER_DIM = '[@media(hover:hover)]:[[role=list]:has(button:hover)_button:not(:hover)>&]:opacity-50'

const tipText = (index, count, unit) => `${formatRating(RATING_VALUES[index])}점 · ${count}${unit}`

// distribution: API의 [{ rating, count }] 10칸(0.5점부터 5점까지)
// unit: 한 대상의 분포는 사람마다 한 번이라 '명', 한 사용자가 여러 대상에 남긴 분포는 '건'
// onSelectRating이 주어지면 평가가 있는 막대를 클릭·Enter로 선택해 해당 별점만 필터링 가능
// compact: 옆 칸 정보 카드와 좁은 리뷰 화면용 낮은 분포. 막대 영역 48px이고 막대 아래 안내 문장 생략
// flushTop: 툴팁 자리로 비워 둔 위 여백(28px)을 줄임. 툴팁이 위로 나가므로 바로 위에 글자가 없고 자르지 않는 상자 안에서만
export default function RatingHistogram({ distribution, unit = '명', selectedRating = null, onSelectRating, compact = false, flushTop = false, className = '' }) {
    const counts = distributionCounts(distribution)
    const total = counts.reduce((a, b) => a + b, 0)
    const max = Math.max(...counts, SCALE_MIN)
    const summary = total === 0
        ? '아직 평가가 없습니다'
        : `별점 분포: ${counts.map((c, i) => `${formatRating(RATING_VALUES[i])}점 ${c}${unit}`).join(', ')}`

    // 툴팁 하나가 막대 사이를 옮겨 다닌다. previous는 이어서 옮겨 온 경우에만 값이 있다.
    const [tip, setTip] = useState({ index: 0, previous: null, tick: 0, visible: false })
    const wrapRef = useRef(null)
    const tipRef = useRef(null)
    const measureRef = useRef(null)
    const columnRefs = useRef([])

    const show = (index) => setTip((current) => (
        current.visible && current.index === index
            ? current
            : { index, previous: current.visible ? current.index : null, tick: current.tick + 1, visible: true }
    ))
    const [tabIndex, setTabIndex] = useState(0)
    const hide = () => setTip((current) => (current.visible ? { ...current, visible: false } : current))

    useLayoutEffect(() => {
        const tipEl = tipRef.current
        const wrap = wrapRef.current
        const column = columnRefs.current[tip.index]
        const measureEl = measureRef.current
        if (!tip.visible || !tipEl || !wrap || !column || !measureEl) return

        const width = measureEl.offsetWidth + TIP_PADDING
        const available = wrap.clientWidth
        const center = column.offsetLeft + column.offsetWidth / 2
        const left = Math.min(Math.max(center - width / 2, 0), Math.max(available - width, 0))
        if (tip.previous === null) delete tipEl.dataset.dir
        else tipEl.dataset.dir = tip.index > tip.previous ? 'next' : 'prev'
        tipEl.style.left = `${left}px`
        tipEl.style.right = `${available - left - width}px`
        tipEl.style.bottom = `${column.firstElementChild.offsetHeight + TIP_GAP}px`
    }, [tip, summary])

    const toggleRating = (index) => {
        if (!onSelectRating || counts[index] === 0) return
        const value = RATING_VALUES[index]
        onSelectRating(selectedRating === value ? null : value)
    }

    const handleKeyDown = (event, index) => {
        if (event.key === 'Escape') {
            hide()
            return
        }
        if ((event.key === 'Enter' || event.key === ' ') && onSelectRating && counts[index] > 0) {
            event.preventDefault()
            toggleRating(index)
            return
        }
        const last = counts.length - 1
        const target = {
            ArrowRight: Math.min(index + 1, last),
            ArrowLeft: Math.max(index - 1, 0),
            Home: 0,
            End: last,
        }[event.key]
        if (target === undefined) return
        event.preventDefault()
        columnRefs.current[target]?.focus()
    }

    // 누를 수 있는 막대는 터치도 첫 탭에 바로 별점 필터 토글. 터치는 hover가 없으므로 고른 막대의 수치 툴팁을 함께 표시하고,
    // 누를 수 없는 막대는 첫 탭에 툴팁 표시, 두 번째 탭에 숨김
    const touchRef = useRef({ touch: false, wasShown: false })
    const handlePointerDown = (event, index) => {
        touchRef.current = { touch: event.pointerType === 'touch', wasShown: tip.visible && tip.index === index }
    }
    const handleClick = (index) => {
        const { touch, wasShown } = touchRef.current
        const selectable = Boolean(onSelectRating) && counts[index] > 0
        if (touch) {
            if (selectable ? selectedRating === RATING_VALUES[index] : wasShown) hide()
            else show(index)
        }
        if (selectable) toggleRating(index)
    }

    // 히스토그램 바깥을 탭하면 툴팁 숨김
    useEffect(() => {
        if (!tip.visible) return undefined
        const onOutside = (event) => {
            if (!wrapRef.current?.contains(event.target)) hide()
        }
        document.addEventListener('pointerdown', onOutside)
        return () => document.removeEventListener('pointerdown', onOutside)
    }, [tip.visible])

    const dir = tip.previous !== null && tip.index < tip.previous ? -1 : 1

    if (total === 0) {
        return (
            <div className={className}>
                {/* 평가가 있을 때 표 없는 칸과 같은 회색 바닥선 */}
                <div className="flex items-end gap-1" aria-hidden="true">
                    {counts.map((_, i) => (
                        <div key={i} className="h-1 flex-1 rounded-full bg-mb-border" />
                    ))}
                </div>
                <div className="mt-1 flex justify-between text-sm text-mb-text-2" aria-hidden="true">
                    <span className="inline-flex items-center gap-0.5">0.5<Star className="h-3 w-3 fill-current" /></span>
                    <span className="inline-flex items-center gap-0.5">5<Star className="h-3 w-3 fill-current" /></span>
                </div>
                <p className="mt-2 text-sm text-mb-text-2">아직 별점 분포가 없습니다 · 첫 평가를 남기면 채워집니다.</p>
            </div>
        )
    }

    return (
        <div className={className}>
            <div
                ref={wrapRef}
                className={`relative ${flushTop ? 'pt-1' : 'pt-7'}`}
                onPointerLeave={(event) => { if (event.pointerType !== 'touch') hide() }}
                onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hide() }}
            >
                {/* 막대 사이 4px는 칸 사이 간격이 아니라 칸 안쪽 여백. 빈틈 없이 눌리고, 양 끝 막대는 바깥으로 2px 넓힌 만큼 제자리 */}
                <div className={`-mx-0.5 flex items-end ${compact ? 'h-12' : 'h-24'}`} role="list" aria-label={summary}>
                    {counts.map((count, i) => {
                        const ratingValue = RATING_VALUES[i]
                        const selectable = Boolean(onSelectRating) && count > 0
                        const selected = selectedRating === ratingValue
                        const dimmed = selectedRating != null && !selected
                        const bar = (
                            <div
                                // 표가 없는 칸은 3px 회색 바닥선만. 앰버는 실제 평가가 있는 칸에만.
                                // 낮은 분포의 6%는 바닥선보다 낮으므로 최소 높이 6px
                                className={`mb-bar w-full transition-[background-color,opacity] ${count === 0 ? 'h-[3px] rounded-sm bg-mb-border' : `rounded-t ${compact ? 'min-h-1.5' : ''} ${selected ? 'bg-mb-accent' : dimmed ? 'bg-mb-star opacity-35' : 'bg-mb-star'} ${selectable && selectedRating == null ? HOVER_DIM : ''}`}`}
                                style={count === 0 ? undefined : { height: `${Math.max((count / max) * 100, 6)}%` }}
                            />
                        )
                        if (selectable) {
                            return (
                                <div key={i} role="listitem" className="flex h-full w-[10%]">
                                    <button
                                        ref={(node) => { columnRefs.current[i] = node }}
                                        type="button"
                                        tabIndex={i === tabIndex ? 0 : -1}
                                        aria-label={`${formatRating(ratingValue)}점 ${count}${unit}`}
                                        aria-pressed={selected}
                                        onPointerEnter={(event) => { if (event.pointerType !== 'touch') show(i) }}
                                        onPointerDown={(event) => handlePointerDown(event, i)}
                                        onClick={() => handleClick(i)}
                                        onFocus={() => { setTabIndex(i); show(i) }}
                                        onKeyDown={(event) => handleKeyDown(event, i)}
                                        className="flex h-full w-full cursor-pointer items-end rounded-t px-0.5 focus-visible:outline-offset-[-2px]"
                                    >
                                        {bar}
                                    </button>
                                </div>
                            )
                        }
                        return (
                            <div
                                key={i}
                                ref={(node) => { columnRefs.current[i] = node }}
                                role="listitem"
                                tabIndex={i === tabIndex ? 0 : -1}
                                aria-label={`${formatRating(ratingValue)}점 ${count}${unit}`}
                                onPointerEnter={(event) => { if (event.pointerType !== 'touch') show(i) }}
                                onPointerDown={(event) => handlePointerDown(event, i)}
                                onClick={() => handleClick(i)}
                                onFocus={() => { setTabIndex(i); show(i) }}
                                onKeyDown={(event) => handleKeyDown(event, i)}
                                className="flex h-full w-[10%] items-end rounded-t px-0.5"
                            >
                                {bar}
                            </div>
                        )
                    })}
                </div>
                <span ref={measureRef} aria-hidden="true" className="invisible absolute left-0 top-0 whitespace-nowrap text-sm">
                    {tipText(tip.index, counts[tip.index], unit)}
                </span>
                <div
                    ref={tipRef}
                    aria-hidden="true"
                    className={`mb-tip pointer-events-none absolute z-10 h-6 overflow-hidden whitespace-nowrap rounded-md bg-mb-text text-sm leading-6 text-white ${tip.visible ? 'opacity-100' : 'opacity-0'}`}
                >
                    {tip.previous !== null && (
                        <span key={`out-${tip.tick}`} className="mb-tip-out absolute inset-x-0 top-0 text-center" style={{ '--dir': dir }}>
                            {tipText(tip.previous, counts[tip.previous], unit)}
                        </span>
                    )}
                    <span
                        key={`in-${tip.tick}`}
                        className={`absolute inset-x-0 top-0 text-center ${tip.previous !== null ? 'mb-tip-in' : ''}`}
                        style={{ '--dir': dir }}
                    >
                        {tipText(tip.index, counts[tip.index], unit)}
                    </span>
                </div>
            </div>
            <div className="mt-1 flex justify-between text-sm text-mb-text-2" aria-hidden="true">
                <span className="inline-flex items-center gap-0.5">0.5<Star className="h-3 w-3 fill-current" /></span>
                <span className="inline-flex items-center gap-0.5">5<Star className="h-3 w-3 fill-current" /></span>
            </div>
            {onSelectRating && !compact && (
                <p className="mt-1.5 text-sm text-mb-text-2">
                    {selectedRating != null ? (
                        <>
                            {formatRating(selectedRating)}점
                            <span className="[@media(hover:hover)]:hidden"> · {counts[RATING_VALUES.indexOf(selectedRating)]}{unit} ·</span>
                            {' 리뷰 필터 적용 중'}
                        </>
                    ) : '막대를 눌러 해당 별점 리뷰만 볼 수 있습니다.'}
                </p>
            )}
        </div>
    )
}
