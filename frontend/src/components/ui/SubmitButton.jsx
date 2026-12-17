import { LoaderCircle } from 'lucide-react'
import Button from './Button'
import SwapText from './SwapText'

// status: idle → loading → done. 문구는 내려가며 스피너로, 완료되면 체크가 그려지고 문구가 올라온다. 버튼 모양은 그대로다.
export default function SubmitButton({ status = 'idle', label, loadingLabel = '처리 중', doneLabel = '완료', className = '', ...rest }) {
    const text = status === 'loading' ? loadingLabel : status === 'done' ? doneLabel : label

    return (
        <Button
            type="submit"
            disabled={status !== 'idle'}
            busy={status !== 'idle'}
            aria-busy={status === 'loading' || undefined}
            className={className}
            {...rest}
        >
            <span className="mb-submit-lead" data-on={status !== 'idle' || undefined} aria-hidden="true">
                {status === 'loading' && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {status === 'done' && (
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path className="mb-check-draw" pathLength="1" d="M20 6 9 17l-5-5" />
                    </svg>
                )}
            </span>
            <SwapText direction={status === 'loading' ? 'down' : 'up'}>{text}</SwapText>
        </Button>
    )
}
