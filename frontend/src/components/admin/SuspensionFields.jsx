import { useId } from 'react'
import { ErrorNotice, FIELD_CLASS } from '../ui'

export const MAX_REASON = 500

// 정지 기간 선택 + 사유 입력. 신고 처리 패널('안 함' 포함)과 회원 상세 정지 대화상자가 함께 씀.
// 사유 칸은 정지를 고른 경우에만 보임('안 함'이 없는 선택지면 늘 보임)
export default function SuspensionFields({
    legend,
    options,
    value,
    onChange,
    reason,
    onReasonChange,
    reasonError,
    reasonId,
    disabled = false,
    note,
    reasonHint = '회원에게는 보이지 않음',
    className = '',
}) {
    const groupName = useId()
    const errorId = useId()
    const showReason = value !== 'none'

    return (
        <fieldset className={className} disabled={disabled}>
            <legend className="text-title font-semibold text-mb-text">{legend}</legend>
            {note && <p className="mt-1 text-sm text-mb-text-2">{note}</p>}
            <div className="mt-2 inline-flex flex-wrap gap-1 rounded-lg bg-mb-surface-2 p-1">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className="relative flex h-9 cursor-pointer items-center rounded-md px-4 text-sm font-semibold text-mb-text-2 transition-colors before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:text-mb-text has-[:checked]:bg-mb-surface has-[:checked]:text-mb-text has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-mb-accent has-[:disabled]:cursor-not-allowed"
                    >
                        <input
                            type="radio"
                            name={groupName}
                            value={option.value}
                            checked={value === option.value}
                            onChange={() => onChange(option.value)}
                            className="sr-only"
                        />
                        {option.label}
                    </label>
                ))}
            </div>
            {showReason && (
                <div className="mt-3">
                    <label htmlFor={reasonId} className="block text-title font-semibold text-mb-text">
                        정지 사유 <span className="text-sm font-normal text-mb-text-2">(필수, {reasonHint})</span>
                    </label>
                    <input
                        id={reasonId}
                        value={reason}
                        onChange={(event) => onReasonChange(event.target.value)}
                        maxLength={MAX_REASON}
                        aria-invalid={Boolean(reasonError)}
                        aria-describedby={reasonError ? errorId : undefined}
                        className={`mt-2 h-11 ${FIELD_CLASS}`}
                    />
                    <ErrorNotice id={errorId} className="mt-1">{reasonError}</ErrorNotice>
                </div>
            )}
        </fieldset>
    )
}
