import { Link } from 'react-router-dom'
import Tooltip from './Tooltip'

const TONES = {
    body: 'h-11 w-11 bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3',
    // 채움 없는 단추. 회색으로 차오르는 줄 위에서도 보이도록 hover 면은 한 단계 진하게
    plain: 'h-11 w-11 text-mb-text-2 hover:bg-mb-surface-3 hover:text-mb-text',
    cover: 'h-12 w-12 text-mb-on-cover shadow-[inset_0_0_0_1.5px_var(--mb-on-cover-line)] hover:bg-mb-on-cover-hover',
    // 색 머리의 제목 옆 작은 단추. 보이는 원은 32·36px, 눌림 영역은 44px
    coverPlain: "relative h-8 w-8 text-mb-on-cover-2 before:absolute before:-inset-1.5 before:content-[''] hover:bg-mb-on-cover-hover hover:text-mb-on-cover aria-expanded:bg-mb-on-cover-hover aria-expanded:text-mb-on-cover md:h-9 md:w-9 md:before:-inset-1 [&_svg]:!h-[18px] [&_svg]:!w-[18px] md:[&_svg]:!h-5 md:[&_svg]:!w-5",
}

// 켜진 상태(나중에 듣기 등)는 면을 채워 구분. 올리면 본문·머리의 주 버튼(Button)과 같은 색
const ACTIVE = {
    body: 'h-11 w-11 bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover',
    cover: 'mb-head-btn h-12 w-12 bg-mb-head-btn text-mb-head-btn-ink',
}

// 글자 없는 원형 단추(좋아요·리스트에 담기·나중에 듣기·더 보기). label이 aria-label과 툴팁에 함께 쓰임.
// 숫자가 있으면 label에 넣음(예: '좋아요 12').
// 목록 줄마다 있어 label에 대상 이름이 붙는 단추는 tooltip으로 짧은 문구만 보임. 긴 이름표가 화면 밖으로 나가지 않게.
// 단추가 연 메뉴가 떠 있는 동안(aria-expanded)에는 툴팁이 메뉴와 겹치지 않게 숨김. 열림 표시를 단추에 직접 다는 ActionSheet는 menuOpen으로 알림.
// caption은 툴팁을 볼 수 없는 휴대폰에서 원 아래에 보이는 짧은 이름. 단추 안이라 함께 눌리고, 음성 입력으로도 누르도록 label에 들어 있는 말만 씀
export default function RoundButton({ label, tooltip = label, caption, tone = 'body', to, pressed, active = false, menuOpen, className = '', children, ...rest }) {
    // aria-disabled는 이유를 툴팁으로 알려야 해서 초점은 받는 비활성(저장 안 된 곡의 좋아요)
    const classes = `mb-tap inline-flex shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:h-[19px] [&_svg]:w-[19px] ${(active ? ACTIVE : TONES)[tone] ?? TONES.body} ${caption ? 'max-md:relative' : ''} ${className}`
    const content = (
        <>
            {children}
            {caption && (
                <span aria-hidden="true" className="absolute left-1/2 top-full min-w-full -translate-x-1/2 whitespace-nowrap pt-1.5 text-center text-sm font-medium leading-5 text-mb-on-cover md:hidden">
                    {caption}
                </span>
            )}
        </>
    )

    return (
        <Tooltip label={tooltip} tone={tone === 'coverPlain' ? 'cover' : tone} muted={menuOpen ?? rest['aria-expanded'] === true} className={caption ? 'max-md:pb-[1.625rem]' : ''}>
            {to ? (
                <Link to={to} aria-label={label} className={classes} {...rest}>
                    {content}
                </Link>
            ) : (
                <button type="button" aria-label={label} aria-pressed={pressed} className={classes} {...rest}>
                    {content}
                </button>
            )}
        </Tooltip>
    )
}
