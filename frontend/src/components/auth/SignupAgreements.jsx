import { AGREEMENT_ITEMS } from './agreementItems'

const CHECKBOX = 'h-5 w-5 shrink-0 accent-mb-accent'
const LINK = 'inline-flex h-11 min-w-11 shrink-0 items-center justify-center px-2 text-sm font-semibold text-mb-accent-text hover:underline'

// 필수 동의 3개와 모두 동의. 약관·방침은 입력 중인 가입 내용이 사라지지 않도록 새 탭으로 연다
export default function SignupAgreements({ value, onChange, error, noteId }) {
    const allChecked = AGREEMENT_ITEMS.every((item) => value[item.key])

    const toggleAll = (checked) => {
        onChange(Object.fromEntries(AGREEMENT_ITEMS.map((item) => [item.key, checked])))
    }

    return (
        <fieldset className="mt-5" aria-describedby={error ? noteId : undefined}>
            <legend className="text-title font-semibold">약관 동의</legend>

            <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 border-b border-mb-border text-title font-semibold text-mb-text">
                <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={(event) => toggleAll(event.target.checked)}
                    className={CHECKBOX}
                />
                모두 동의
            </label>

            {AGREEMENT_ITEMS.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-2">
                    <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-body text-mb-text">
                        <input
                            id={`signup-agree-${item.key}`}
                            type="checkbox"
                            checked={value[item.key]}
                            onChange={(event) => onChange({ ...value, [item.key]: event.target.checked })}
                            className={CHECKBOX}
                            aria-invalid={Boolean(error) && !value[item.key]}
                        />
                        <span><span className="text-mb-text-2">[필수]</span> {item.label}</span>
                    </label>
                    {item.to && (
                        <a href={item.to} target="_blank" rel="noopener" className={LINK}>
                            보기<span className="sr-only"> (새 탭에서 열림)</span>
                        </a>
                    )}
                </div>
            ))}
        </fieldset>
    )
}
