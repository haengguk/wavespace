import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '../../ui'
import CohortTable from '../charts/CohortTable'
import { SIGNUP_METHOD_LABELS, formatCount, formatMonthDay } from '../../../utils/adminStats'
import { CARD, ROW_LINK } from './overviewParts'

export function RetentionPanel({ retention }) {
    if (retention.cohorts.length === 0) {
        return <p className={`${CARD} px-4 py-8 text-center text-sm text-mb-text-2`}>아직 가입 주 기록이 없습니다</p>
    }
    // 기록 시작 전에 끝난 주가 실제로 있을 때만 빈칸 사유 안내
    const oldest = retention.cohorts.reduce((min, cohort) => (cohort.week < min ? cohort.week : min), retention.cohorts[0].week)
    const beforeRecords = retention.visitsSince != null && retention.visitsSince > oldest
    return (
        <div className={`${CARD} p-4 md:p-5`}>
            <CohortTable cohorts={retention.cohorts} />
            {beforeRecords && (
                <p className="mt-2 text-sm text-mb-text-2">방문 기록이 {formatMonthDay(retention.visitsSince)}부터 있어 그 전에 끝난 주는 비어 있습니다</p>
            )}
        </div>
    )
}

function PeopleList({ title, people, emptyText }) {
    return (
        <div className={`${CARD} overflow-hidden`}>
            <h3 className="px-4 pt-4 text-lead font-semibold text-mb-text md:px-5">{title}</h3>
            {people.length === 0
                ? <p className="px-4 pb-5 pt-3 text-sm text-mb-text-2 md:px-5">{emptyText}</p>
                : (
                    <ul className="mt-2 divide-y divide-mb-border">
                        {people.map((person) => (
                            <li key={person.id}>
                                <Link to={`/admin/users/${person.id}`} className={ROW_LINK}>
                                    <Avatar name={person.username} path={person.avatarPath} size={32} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-title font-semibold text-mb-text">{person.username}</span>
                                        <span className="block text-sm text-mb-text-2">{person.sub}</span>
                                    </span>
                                    <ChevronRight className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
        </div>
    )
}

export function PeopleGrid({ engagement }) {
    const recent = engagement.recentSignups.map((person) => ({
        ...person,
        sub: `${formatMonthDay(person.createdAt)} 가입 · ${SIGNUP_METHOD_LABELS[person.signupMethod] ?? person.signupMethod}`,
    }))
    const active = engagement.activeMembers.map((person) => ({ ...person, sub: `활동 ${formatCount(person.activityCount)}건` }))
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <PeopleList title="최근 가입" people={recent} emptyText="아직 가입한 회원이 없습니다" />
            <PeopleList title="이 기간 활발한 회원" people={active} emptyText="이 기간에 활동한 회원이 없습니다" />
        </div>
    )
}
