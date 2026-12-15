import { bucketLabel } from './timeSeries'

// 날짜 축은 처음·가운데·끝 세 글자만. 끝 칸은 진행 중인 오늘(이번 주). 양 끝 글자는 칸 밖으로 나가지 않게 가장자리에 붙임
export default function TimeAxis({ dates, unit = 'DAY' }) {
    const count = dates.length
    if (count === 0) return null
    const marks = count === 1 ? [0] : count === 2 ? [0, 1] : [0, Math.floor((count - 1) / 2), count - 1]
    const text = (index) => (index === count - 1 ? (unit === 'WEEK' ? '이번 주' : '오늘') : bucketLabel(dates[index], unit))

    return (
        <div aria-hidden="true" className="relative mt-1 h-5 text-sm text-mb-text-2">
            {marks.map((index, position) => {
                const first = position === 0 && marks.length > 1
                const last = position === marks.length - 1 && marks.length > 1
                return (
                    <span
                        key={index}
                        className="absolute top-0 whitespace-nowrap"
                        style={first
                            ? { left: 0 }
                            : last
                                ? { right: 0 }
                                : { left: `${((index + 0.5) / count) * 100}%`, transform: 'translateX(-50%)' }}
                    >
                        {text(index)}
                    </span>
                )
            })}
        </div>
    )
}
