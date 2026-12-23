import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ChevronLeft, ExternalLink, OctagonAlert } from 'lucide-react'
import { adminUserUrl } from '../api/admin'
import { UserStatusBadges, WithdrawnAvatar } from '../components/admin/AdminBadge'
import {
    AccountCard,
    AuditCard,
    DetailSection,
    RecentWritingsCard,
    ReportsCard,
    VisitCard,
} from '../components/admin/UserDetailSections'
import { ADMIN_LINK } from '../components/admin/linkClass'
import { LiftSuspensionDialog, RemoveAvatarDialog, RevokeSessionsDialog, SuspendDialog } from '../components/admin/UserActionDialogs'
import { ActivityKpis, ActivityMixCard } from '../components/admin/users/UserActivity'
import { formatFullDate, localToday, signupSentence, suspensionUntilText } from '../components/admin/userLabels'
import { Avatar, Button, ErrorNotice, Skeleton } from '../components/ui'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { isOperator } from '../utils/userName'
import NotFoundPage from './NotFoundPage'

function DetailSkeleton() {
    return (
        <div aria-busy="true" className="mt-4">
            <div className="flex items-center gap-4">
                <Skeleton circle width={64} height={64} />
                <div className="flex-1">
                    <Skeleton width={180} height={32} />
                    <Skeleton width={260} className="mt-1" />
                </div>
            </div>
            <Skeleton height={220} borderRadius={8} className="mt-10" />
            <Skeleton height={120} borderRadius={8} className="mt-10" />
        </div>
    )
}

// 머리 오른쪽 동작. 탈퇴·관리자·본인은 동작 대신 이유 한 줄
function HeaderActions({ user, self, onOpen }) {
    if (user.status === 'WITHDRAWN') {
        return <p className="text-sm text-mb-text-2">{formatFullDate(user.withdrawnAt)}에 탈퇴한 회원입니다. 기록만 볼 수 있습니다.</p>
    }
    if (user.role === 'ADMIN' || self) {
        return <p className="text-sm text-mb-text-2">관리자 계정은 정지·로그아웃·사진 삭제 대상이 아닙니다.</p>
    }
    const suspended = user.status === 'SUSPENDED'
    return (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap md:justify-end">
            {user.avatarPath && <Button variant="secondary" onClick={() => onOpen('avatar')}>사진 삭제</Button>}
            <Button variant="secondary" onClick={() => onOpen('revoke')}>모든 기기에서 로그아웃</Button>
            {suspended
                ? <Button variant="secondary" onClick={() => onOpen('lift')}>정지 해제</Button>
                : <Button variant="danger" onClick={() => onOpen('suspend')}>이용 정지</Button>}
        </div>
    )
}

export default function AdminUserDetailPage() {
    const { userId } = useParams()
    const location = useLocation()
    const { user: me } = useAuth()
    const toast = useToast()
    const detail = useRetainedData(adminUserUrl(userId), 'Failed to fetch admin user detail')
    const [dialog, setDialog] = useState(null)
    const [today] = useState(localToday)
    const [now] = useState(() => Date.now())
    const user = detail.data
    useDocumentTitle(user ? `${user.username} · 회원 관리` : '회원 관리')

    if (detail.forbidden || detail.errorStatus === 404) return <NotFoundPage />

    // 목록에서 왔으면 그 조건(검색·상태·정렬·페이지) 그대로 돌아감
    const backTo = `/admin/users${location.state?.listSearch ?? ''}`
    const thisYear = Number(today.slice(0, 4))

    const finish = (message) => {
        setDialog(null)
        toast(message)
        detail.retry()
    }

    return (
        <div className="pt-6">
            <Link to={backTo} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-title font-semibold text-mb-text-2 hover:text-mb-text">
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                회원 목록으로
            </Link>

            {detail.error && !user && (
                <div className="mt-4 flex items-center gap-2">
                    <ErrorNotice>회원 정보를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="px-3" onClick={detail.retry}>다시 시도</Button>
                </div>
            )}
            {!user && !detail.error && <DetailSkeleton />}

            {user && (
                <div className="mb-results" aria-busy={detail.busy}>
                    <header className="mt-2 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="flex min-w-0 items-start gap-4">
                            {user.status === 'WITHDRAWN' ? <WithdrawnAvatar size={64} /> : <Avatar name={user.username} path={user.avatarPath} operator={isOperator(user)} size={64} />}
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <h1 className="break-all text-headline font-bold leading-tight text-mb-text sm:text-display-sm">{user.username}</h1>
                                    <UserStatusBadges role={user.role} status={user.status} suspendedUntil={user.suspendedUntil} />
                                </div>
                                <p className="mt-1 text-sm tabular-nums text-mb-text-2">
                                    회원 #{user.id} · {formatFullDate(user.createdAt)} 가입 · {signupSentence(user.signupMethod)}
                                </p>
                                {user.status !== 'WITHDRAWN' && (
                                    <Link to={`/users/${user.id}`} className={`mt-1 inline-flex min-h-11 items-center gap-1 text-sm ${ADMIN_LINK}`}>
                                        공개 프로필 보기
                                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        </div>
                        <div className="md:max-w-[22rem] md:pt-1">
                            <HeaderActions user={user} self={me?.id === user.id} onOpen={setDialog} />
                        </div>
                    </header>

                    {user.status === 'SUSPENDED' && (
                        <div className="mb-admin-alert mt-4 flex items-start gap-2.5 px-4 py-3 text-body md:px-5">
                            <OctagonAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                            <p className="min-w-0 break-words">
                                <b className="font-semibold">{suspensionUntilText(user.suspendedUntil)} 정지 중</b>
                                {user.suspensionReason && <> · 사유: {user.suspensionReason}</>}
                            </p>
                        </div>
                    )}
                    {detail.error && (
                        <div className="mt-4 flex items-center gap-2">
                            <ErrorNotice>최신 정보를 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="px-3" onClick={detail.retry}>다시 시도</Button>
                        </div>
                    )}

                    {/* 방문 칸이 이 화면의 주인공이라 좁은 화면에서도 첫 화면 안에 들도록 계정보다 먼저.
                        1200px 본문에서는 달력 오른쪽이 비고 계정 라벨·값이 멀어져 둘을 나란히 */}
                    <div className="xl:grid xl:grid-cols-2 xl:gap-6">
                        <DetailSection id="admin-user-visits" title="방문">
                            <VisitCard visits={user.visits} />
                        </DetailSection>
                        <DetailSection id="admin-user-account" title="계정">
                            <AccountCard user={user} today={today} />
                        </DetailSection>
                    </div>
                    <DetailSection id="admin-user-activity" title="활동">
                        <ActivityKpis user={user} />
                        <div className="mt-3"><ActivityMixCard weeklyActivity={user.weeklyActivity} /></div>
                        <div className="mt-3"><RecentWritingsCard user={user} thisYear={thisYear} /></div>
                    </DetailSection>
                    <DetailSection id="admin-user-reports" title="받은 신고">
                        <ReportsCard reports={user.reports} now={now} />
                    </DetailSection>
                    <DetailSection id="admin-user-audit" title="관리 기록">
                        <AuditCard userId={user.id} logs={user.auditLogs} />
                    </DetailSection>
                </div>
            )}

            {user && dialog === 'suspend' && (
                <SuspendDialog
                    user={user}
                    onCancel={() => setDialog(null)}
                    onDone={(result) => finish(`${suspensionUntilText(result.suspendedUntil)} 정지했습니다.`)}
                />
            )}
            {user && dialog === 'lift' && (
                <LiftSuspensionDialog user={user} onCancel={() => setDialog(null)} onDone={() => finish('정지를 해제했습니다.')} />
            )}
            {user && dialog === 'avatar' && (
                <RemoveAvatarDialog user={user} onCancel={() => setDialog(null)} onDone={() => finish('프로필 사진을 지웠습니다.')} />
            )}
            {user && dialog === 'revoke' && (
                <RevokeSessionsDialog
                    user={user}
                    activeSessions={user.account.activeSessions}
                    onCancel={() => setDialog(null)}
                    onDone={() => finish('모든 기기에서 로그아웃했습니다.')}
                />
            )}
        </div>
    )
}
