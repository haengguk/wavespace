import { Link } from 'react-router-dom'
import Tooltip from './Tooltip'

const TONES = {
    body: 'h-11 w-11 bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3',
    cover: 'h-12 w-12 text-mb-on-cover shadow-[inset_0_0_0_1.5px_var(--mb-on-cover-line)] hover:bg-mb-on-cover-hover',
}

// 켜진 상태(나중에 듣기 등)는 면을 채워 구분
const ACTIVE = {
    body: 'h-11 w-11 bg-mb-accent text-mb-accent-ink',
    cover: 'h-12 w-12 bg-mb-head-btn text-mb-head-btn-ink',
}

// 글자 없는 원형 단추(좋아요·리스트에 담기·나중에 듣기·더 보기). label이 aria-label과 툴팁에 함께 쓰임.
// 숫자가 있으면 label에 넣음(예: '좋아요 12')
export default function RoundButton({ label, tone = 'body', to, pressed, active = false, className = '', children, ...rest }) {
    // aria-disabled는 이유를 툴팁으로 알려야 해서 초점은 받는 비활성(저장 안 된 곡의 좋아요)
    const classes = `mb-tap inline-flex shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:h-[19px] [&_svg]:w-[19px] ${(active ? ACTIVE : TONES)[tone] ?? TONES.body} ${className}`

    return (
        <Tooltip label={label} tone={tone}>
            {to ? (
                <Link to={to} aria-label={label} className={classes} {...rest}>
                    {children}
                </Link>
            ) : (
                <button type="button" aria-label={label} aria-pressed={pressed} className={classes} {...rest}>
                    {children}
                </button>
            )}
        </Tooltip>
    )
}
