import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { InfoGrid } from '../ui'
import AdminBadge from './AdminBadge'
import AuditRow from './AuditRow'
import VisitCalendar from './VisitCalendar'
import { TARGET_TYPE_LABEL } from './reportLabels'
import { PROVIDER_LABELS, formatFullDate, formatShortDate, formatVisitDay, signupMethodLabel } from './userLabels'
import { formatCount } from '../../utils/adminStats'
import { formatRelativeTime } from '../../utils/formatRelativeTime'

const CARD = 'mb-tile'
const ROW = 'flex min-h-12 items-center gap-3 px-4 py-3 md:px-5'
const ROW_LINK = `${ROW} transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]`

export function DetailSection({ id, title, children }) {
    return (
        <section aria-labelledby={id} className="mt-10 flex flex-col">
            <h2 id={id} className="text-xl font-semibold text-mb-text">{title}</h2>
            <div className="mt-3 flex-1">{children}</div>
        </section>
    )
}

function LoginMethods({ account, today }) {
    const lines = []
    // 로그인 아이디가 없는 비밀번호 계정은 인증된 이메일로만 비밀번호 로그인
    if (account.hasPassword) lines.push(account.loginId ? `아이디 ${account.loginId} · 비밀번호` : '이메일·비밀번호')
    account.identities.forEach((identity) => {
        const parts = [PROVIDER_LABELS[identity.provider] ?? identity.provider, `${formatFullDate(identity.linkedAt)} 연결`]
        if (identity.lastLoginAt) parts.push(`마지막 로그인 ${formatVisitDay(identity.lastLoginAt, today)}`)
        lines.push(parts.join(' · '))
    })
    if (lines.length === 0) return '없음'
    return (
        <span className="flex flex-col items-end gap-0.5">
            {lines.map((line) => <span key={line}>{line}</span>)}
        </span>
    )
}

export function AccountCard({ user, today }) {
    const { account } = user
    const email = account.emailMasked
        ? `${account.emailMasked} · ${account.emailVerified ? '인증됨' : '인증 안 됨'}`
        : '없음'
    return (
        <div className={`${CARD} h-full px-4 pb-1 md:px-5`}>
            <InfoGrid
                items={[
                    // 좁은 화면에서 라벨이 두 줄로 갈라지지 않도록 단어 사이를 줄바꿈 없는 공백으로
                    { label: '가입 경로', value: signupMethodLabel(user.signupMethod) },
                    { label: '로그인 수단', value: <LoginMethods account={account} today={today} /> },
                    { label: '이메일', value: email },
                    { label: '온보딩', value: account.onboardedAt ? `완료 · ${formatFullDate(account.onboardedAt)}` : '안 함' },
                    { label: '약관 동의', value: account.termsAgreedAt ? formatFullDate(account.termsAgreedAt) : '기록 없음' },
                    { label: '로그인된 기기', value: `${formatCount(account.activeSessions)}대` },
                ]}
                // 방문 달력 옆 반 폭(xl)에서는 두 칸이 좁아 값이 여러 줄로 접히므로 1열. 밑줄은 마지막 줄만 빼고(2열이면 두 칸, 1열이면 한 칸)
                className="xl:grid-cols-1 [&>div:nth-last-child(-n+2)]:border-b-0 xl:[&>div:nth-last-child(2)]:border-b"
            />
        </div>
    )
}

export function VisitCard({ visits }) {
    return (
        <div className={`${CARD} h-full p-4 md:p-5`}>
            <VisitCalendar visits={visits} />
        </div>
    )
}

function WritingRow({ writing, thisYear }) {
    const text = writing.title || writing.preview || '내용 없음'
    const content = (
        <>
            <AdminBadge>{TARGET_TYPE_LABEL[writing.type] ?? writing.type}</AdminBadge>
            <span className={`min-w-0 flex-1 truncate text-body ${writing.deleted ? 'text-mb-text-2' : 'text-mb-text'}`}>{text}</span>
            {writing.hiddenByAdmin
                ? <AdminBadge tone="info">관리자가 숨김</AdminBadge>
                : writing.deleted && <AdminBadge>삭제됨</AdminBadge>}
            <time dateTime={writing.createdAt} className="shrink-0 text-sm tabular-nums text-mb-text-2">{formatShortDate(writing.createdAt, thisYear)}</time>
        </>
    )
    return (
        <li>
            {!writing.deleted && writing.path
                ? <Link to={writing.path} className={ROW_LINK}>{content}</Link>
                : <div className={ROW}>{content}</div>}
        </li>
    )
}

export function RecentWritingsCard({ user, thisYear }) {
    const { recentWritings } = user
    return (
        <div className={`${CARD} overflow-hidden`}>
            <h3 className="px-4 pt-4 text-lead font-semibold text-mb-text md:px-5">최근 작성 {recentWritings.length > 0 && <span className="font-normal text-mb-text-2">{recentWritings.length}개</span>}</h3>
            {recentWritings.length === 0
                ? <p className="px-4 pb-5 pt-2 text-sm text-mb-text-2 md:px-5">아직 쓴 글이 없습니다</p>
                : (
                    <ul className="mt-2 divide-y divide-mb-border border-t border-mb-border">
                        {recentWritings.map((writing) => (
                            <WritingRow key={`${writing.type}-${writing.id}`} writing={writing} thisYear={thisYear} />
                        ))}
                    </ul>
                )}
        </div>
    )
}

const REPORT_STATUS = {
    RECEIVED: { tone: 'info', label: '접수' },
    HIDDEN: { tone: 'plain', label: '숨김' },
    DISMISSED: { tone: 'plain', label: '기각' },
}

export function ReportsCard({ reports, now }) {
    const total = reports.received + reports.hidden + reports.dismissed
    if (total === 0) {
        return <p className={`${CARD} px-4 py-5 text-body text-mb-text-2 md:px-5`}>받은 신고가 없습니다</p>
    }
    return (
        <div className={`${CARD} overflow-hidden`}>
            <p className="px-4 py-4 text-body tabular-nums text-mb-text-2 md:px-5">
                접수 <b className="font-semibold text-mb-text">{reports.received}</b>
                {' · '}숨김 <b className="font-semibold text-mb-text">{reports.hidden}</b>
                {' · '}기각 <b className="font-semibold text-mb-text">{reports.dismissed}</b>
                <span className="text-sm"> (신고 건 기준)</span>
            </p>
            <ul className="divide-y divide-mb-border border-t border-mb-border">
                {reports.recent.map((target) => {
                    const status = REPORT_STATUS[target.status]
                    const content = (
                        <>
                            <AdminBadge>{TARGET_TYPE_LABEL[target.type] ?? target.type}</AdminBadge>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-body text-mb-text">{target.title || target.preview || '내용 없음'}</span>
                                <span className="block text-sm tabular-nums text-mb-text-2">
                                    신고 {target.reportCount}건 · 마지막 {formatRelativeTime(target.lastReportedAt, now)}
                                </span>
                            </span>
                            <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
                        </>
                    )
                    return (
                        <li key={`${target.type}-${target.id}`}>
                            {target.status === 'RECEIVED'
                                ? <Link to="/admin/reports" className={ROW_LINK} aria-label={`${target.title || target.preview || '신고 대상'}, 신고 관리에서 처리`}>{content}</Link>
                                : !target.deleted && target.path
                                    ? <Link to={target.path} className={ROW_LINK}>{content}</Link>
                                    : <div className={ROW}>{content}</div>}
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

export function AuditCard({ userId, logs }) {
    if (logs.length === 0) {
        return <p className={`${CARD} px-4 py-5 text-body text-mb-text-2 md:px-5`}>아직 관리 기록이 없습니다</p>
    }
    return (
        <div className={`${CARD} overflow-hidden`}>
            <ul className="divide-y divide-mb-border">
                {logs.map((item) => <AuditRow key={item.id} item={item} showDate />)}
            </ul>
            <Link to={`/admin/audit?subject=${userId}`} className={`${ROW_LINK} border-t border-mb-border text-title font-semibold text-mb-accent-text`}>
                <span className="flex-1">관리 기록 모두 보기</span>
                <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </Link>
        </div>
    )
}
