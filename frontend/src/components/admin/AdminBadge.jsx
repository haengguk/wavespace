import { UserRound } from 'lucide-react'
import { suspensionUntilText } from './userLabels'

// 같은 크기에 검정 진하기만 다르게 구분. strong(검정 면)은 지금 손볼 상태, soft(한 단계 진한 회색·본문 글자)는 역할,
// plain(연회색·보조 글자)은 끝난 상태·유형. 칩에는 테두리를 두지 않으므로 면 단계로만 나눔
const TONES = {
    strong: 'bg-mb-accent text-mb-accent-ink',
    soft: 'bg-mb-surface-3 text-mb-text',
    plain: 'bg-mb-surface-2 text-mb-text-2',
}

// onGround: 따뜻한 종이 바탕 위에 놓일 때 plain의 surface-2가 바탕과 가까워 흰 칩과 1px 테두리로 구분
export default function AdminBadge({ tone = 'plain', onGround = false, className = '', children }) {
    const toneClass = onGround && tone === 'plain' ? 'border border-mb-border/80 bg-mb-surface text-mb-text-2' : TONES[tone]
    return (
        <span className={`inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-md px-2 text-sm font-semibold ${toneClass} ${className}`}>
            {children}
        </span>
    )
}

// 회원 역할·상태 배지. 목록 행과 상세 머리가 함께 씀
export function UserStatusBadges({ role, status, suspendedUntil, onGround = false }) {
    return (
        <>
            {role === 'ADMIN' && <AdminBadge tone="soft">관리자</AdminBadge>}
            {status === 'SUSPENDED' && <AdminBadge tone="strong">정지 중 · {suspensionUntilText(suspendedUntil)}</AdminBadge>}
            {status === 'WITHDRAWN' && <AdminBadge onGround={onGround}>탈퇴</AdminBadge>}
        </>
    )
}

// 탈퇴 회원 자리. 이름 첫 글자 대신 사람 아이콘(이름이 deleted-번호라 첫 글자가 뜻이 없음)
export function WithdrawnAvatar({ size }) {
    return (
        <span
            aria-hidden="true"
            style={{ width: size, height: size }}
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-mb-border text-mb-text-2"
        >
            <UserRound style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={1.75} />
        </span>
    )
}
