import { UserRound } from 'lucide-react'
import { suspensionUntilText } from './userLabels'

const SIZES = { md: 'h-7', sm: 'h-6' }

// 뜻을 글자로 적고 색은 거드는 배지. 색은 admin.css의 .mb-admin-chip[data-tone].
// plain(중립)은 유형·끝난 상태, info(파랑)는 역할·진행, ok·warn·danger는 결과와 지금 손볼 상태. dot은 상태를 나타낼 때만
export default function AdminBadge({ tone = 'plain', size = 'md', dot = false, className = '', children }) {
    return (
        <span data-tone={tone} className={`mb-admin-chip inline-flex ${SIZES[size]} shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-sm font-semibold ${className}`}>
            {dot && <span aria-hidden="true" className="mb-admin-chip-dot h-1.5 w-1.5 shrink-0 rounded-full" />}
            {children}
        </span>
    )
}

// 회원 역할·상태 배지. 목록 행과 상세 머리가 함께 씀
export function UserStatusBadges({ role, status, suspendedUntil }) {
    return (
        <>
            {role === 'ADMIN' && <AdminBadge tone="info">관리자</AdminBadge>}
            {status === 'SUSPENDED' && <AdminBadge tone="danger" dot>정지 중 · {suspensionUntilText(suspendedUntil)}</AdminBadge>}
            {status === 'WITHDRAWN' && <AdminBadge>탈퇴</AdminBadge>}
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
