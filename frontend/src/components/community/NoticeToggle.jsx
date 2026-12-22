import { Check, Megaphone } from 'lucide-react'
import { Button } from '../ui'

// 작성칸 도구줄의 '공지'. 관리자에게만 보임. 글자는 그대로 두고 아이콘과 테두리로 켜짐 표시(SEED 토글 버튼)
export default function NoticeToggle({ on, onChange, ...props }) {
    const Icon = on ? Check : Megaphone
    return (
        <Button
            variant="outline"
            size="sm"
            aria-pressed={on}
            aria-label="공지로 올리기"
            // Safari는 누른 단추에 초점을 주지 않아, 빈 작성칸이 빠져나간 것으로 보고 접히는 일 방지
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onChange(!on)}
            className={on ? '!border-mb-text' : ''}
            {...props}
        >
            <Icon className="h-4 w-4" aria-hidden="true" />
            공지
        </Button>
    )
}
