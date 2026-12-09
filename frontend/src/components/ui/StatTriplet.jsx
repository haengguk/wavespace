import RollingNumber from './RollingNumber'

// 판 배치. 4칸은 모바일 2×2 → 1×4, 7칸은 모바일 4열(마지막 칸이 두 칸 폭) → 1×7
const PANEL_GRID = {
    4: 'grid-cols-2 md:grid-cols-4',
    7: 'grid-cols-4 md:grid-cols-7 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1',
}

// items: [{ label, value, suffix, note, icon }]. note는 라벨 아래 보조 줄(비교 값 등), icon은 숫자 앞 장식(평점 별 등).
// variant "panel"은 칸들을 흰 판 하나에 담아 PANEL_GRID대로 배치하고 왼쪽 정렬.
// onImage는 어두운 사진 띠 위에 얹을 때의 흰 글자(inline 전용)
export default function StatTriplet({ items, variant = 'inline', onImage = false, className = '' }) {
    const panel = variant === 'panel'
    const tone = onImage
        ? { divide: 'divide-white/25', label: 'text-white/80', value: 'text-white', suffix: 'text-white/80' }
        : { divide: 'divide-mb-border', label: 'text-mb-text-2', value: 'text-mb-text', suffix: 'text-mb-text-2' }
    const hasNote = items.some((item) => item.note !== undefined)
    // 별·'/ 5'가 붙은 칸은 글자가 길어 같은 폭이면 구분선에 닿으므로 내용 폭보다 좁아지지 않게 하고 남는 폭만 나눔
    const inlineColumns = `repeat(${items.length}, minmax(max-content, 1fr))`
    return (
        <dl
            className={panel
                ? `grid gap-px overflow-hidden rounded-lg border border-mb-border/80 bg-mb-border ${PANEL_GRID[items.length] ?? PANEL_GRID[4]} ${className}`
                : `flex flex-wrap items-start gap-x-5 gap-y-2 sm:grid sm:gap-x-0 sm:divide-x ${tone.divide} ${className}`}
            style={panel ? undefined : { gridTemplateColumns: inlineColumns }}
        >
            {items.map((item) => (
                <div
                    key={item.label}
                    className={panel
                        ? 'flex flex-col bg-mb-surface px-4 py-4 md:px-5'
                        : 'flex flex-col text-left sm:px-3 sm:text-center sm:first:pl-0 sm:last:pr-0'}
                >
                    <dt className={`mt-0.5 text-sm ${tone.label}`}>{item.label}</dt>
                    <dd className={`order-first text-stat font-bold leading-tight ${tone.value} ${panel ? 'tabular-nums' : ''} ${item.icon ? `flex items-center gap-1.5 whitespace-nowrap ${panel ? '' : 'justify-center'}` : ''}`}>
                        {item.icon}
                        <span>
                            {item.value == null ? '—' : <RollingNumber value={item.value} />}
                            {item.suffix && <span className={`font-normal ${tone.suffix}`}> {item.suffix}</span>}
                        </span>
                    </dd>
                    {/* 비교 줄이 없는 칸도 높이를 맞춰 칸끼리 기준선 유지 */}
                    {hasNote && <dd className="mt-1 min-h-5 text-sm text-mb-text-2">{item.note}</dd>}
                </div>
            ))}
        </dl>
    )
}
