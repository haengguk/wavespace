import DatePickerField from '../ui/DatePickerField'
import { MIN_LISTEN_DATE, todayIso } from '../../utils/listenDate'

// 들은 기록 창(ListenDialog)의 들은 날과 다시 들음 입력. 리뷰 작성 창은 같은 값을 알약 칩으로 받음(ReviewDialog)
export default function ListenFields({ idPrefix, date, onDateChange, relisten, onRelistenChange, disabled = false }) {
    return (
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-x-4">
            <div>
                <label htmlFor={`${idPrefix}-date`} className="mb-1 block text-sm font-semibold text-mb-text">들은 날</label>
                <DatePickerField
                    id={`${idPrefix}-date`}
                    value={date}
                    onChange={onDateChange}
                    min={MIN_LISTEN_DATE}
                    max={todayIso()}
                    disabled={disabled}
                    className="w-full sm:w-48"
                />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-body text-mb-text sm:mt-6">
                <input
                    type="checkbox"
                    checked={relisten}
                    disabled={disabled}
                    onChange={(event) => onRelistenChange(event.target.checked)}
                    className="h-5 w-5 shrink-0 accent-mb-accent"
                />
                다시 들음
            </label>
        </div>
    )
}
