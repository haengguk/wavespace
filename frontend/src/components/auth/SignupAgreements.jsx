import useAfterPress from '../../hooks/useAfterPress'
import { AGREEMENT_ITEMS } from './agreementItems'

const CHECKBOX = 'h-5 w-5 shrink-0 accent-mb-accent'
const LINK = 'inline-flex h-11 min-w-11 shrink-0 items-center justify-center px-2 text-sm font-semibold text-mb-accent-text hover:underline'

// 필수 동의 3개와 모두 동의. 약관·방침은 입력 중인 가입 내용이 사라지지 않도록 새 탭으로 열림.
// onLeave: 덜 동의한 채 묶음 밖으로 초점이 나갔을 때
export default function SignupAgreements({ value, onChange, onLeave, error, noteId }) {
    const afterPress = useAfterPress()
    const allChecked = AGREEMENT_ITEMS.every((item) => value[item.key])

    const toggleAll = (checked) => {
        onChange(Object.fromEntries(AGREEMENT_ITEMS.map((item) => [item.key, checked])))
    }

    const handleBlur = ({ currentTarget: group, target, relatedTarget }) => {
        // 다른 창·탭으로 옮겨 가면 초점이 문서 안 그 칸에 남아 있음
        if (allChecked || group.contains(relatedTarget) || document.activeElement === target) return
        // 약관 글자를 누르면 초점이 먼저 빠졌다가 체크박스로 돌아오고, Safari는 돌아오지도 않으므로 누른 자리로 판단
        afterPress((pressed) => {
            if (!group.contains(pressed)) onLeave()
        })
    }

    return (
        <fieldset className="mt-5" onBlur={handleBlur} aria-describedby={error ? noteId : undefined}>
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
