import { SegmentedControl } from '../ui'
import { RANGE_OPTIONS, formatMonthDayTime } from '../../utils/adminStats'

// 대시보드 탭 머리. 제목과 기준 시각, 오른쪽에 기간 고르기(onRangeChange가 있을 때만).
// 기준 시각은 지금 보이는 데이터의 것만 적음. 오류로 내용을 숨겼으면 이전 응답의 시각도 비움
export default function AdminPageHead({ title, generatedAt, range, onRangeChange, rangeLabel = '통계 기간' }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
                <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">{title}</h1>
                <p className="mt-1 min-h-5 text-sm tabular-nums text-mb-text-2">
                    {generatedAt && `${formatMonthDayTime(generatedAt)} 기준`}
                </p>
            </div>
            {onRangeChange && (
                <SegmentedControl
                    label={rangeLabel}
                    items={RANGE_OPTIONS}
                    value={range}
                    onChange={onRangeChange}
                    className="w-full sm:mt-2 sm:w-auto"
                />
            )}
        </div>
    )
}
