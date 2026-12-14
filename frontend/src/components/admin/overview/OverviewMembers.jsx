import BarList from '../charts/BarList'
import ChartCard from '../charts/ChartCard'
import Donut from '../charts/Donut'
import Funnel from '../charts/Funnel'
import Waterfall from '../charts/Waterfall'
import { biggestDrop } from '../charts/chartFormat'
import { SIGNUP_METHOD_LABELS, formatCount } from '../../../utils/adminStats'
import { fixedParts } from './overviewParts'

// 기간 초 = 지금 회원 − 이 기간 가입 + 이 기간 탈퇴(가입·탈퇴가 모두 기간 안인 회원은 양쪽에서 상쇄)
export function MemberFlowCard({ overview }) {
    const { members, kpis } = overview
    const signups = kpis.signups.value
    const start = members.total - signups + members.withdrawnInRange
    return (
        <ChartCard
            title="회원 수 변화"
            meta="이 기간"
            note={members.suspended > 0 ? `지금 회원에 정지 중 ${formatCount(members.suspended)}명 포함` : null}
        >
            <Waterfall
                title="회원 수 변화"
                noun="명"
                steps={[
                    { key: 'start', label: '기간 초', value: start, kind: 'total' },
                    { key: 'signups', label: '가입', value: signups, kind: 'delta' },
                    { key: 'withdrawn', label: '탈퇴', value: -members.withdrawnInRange, kind: 'delta' },
                    { key: 'now', label: '지금', value: members.total, kind: 'total' },
                ]}
            />
        </ChartCard>
    )
}

const FUNNEL_STEPS = [
    { key: 'signups', label: '가입' },
    { key: 'verified', label: '인증', note: '소셜 가입은 바로 통과' },
    { key: 'onboarded', label: '온보딩' },
    { key: 'rated', label: '첫 평가' },
    { key: 'followed', label: '첫 팔로우' },
    { key: 'returned', label: '7일 안 재방문' },
]

// 마지막 단계는 가입 뒤 7일이 지나야 셀 수 있어 분모가 팔로우까지 간 사람 중 7일이 지난 사람
function funnelSteps(funnel) {
    return FUNNEL_STEPS.map((step) => {
        if (step.key !== 'returned') return { ...step, value: funnel[step.key] }
        const waiting = funnel.followed - funnel.returnEligible
        let note = null
        if (funnel.followed > 0 && funnel.returnEligible === 0) note = '가입 7일이 지난 회원이 아직 없습니다'
        else if (waiting > 0) note = `가입 7일이 지난 ${formatCount(funnel.returnEligible)}명 중`
        return { ...step, value: funnel.returned, of: funnel.returnEligible, note }
    })
}

export function SignupFunnelCard({ engagement }) {
    const { funnel } = engagement
    const steps = funnelSteps(funnel)
    const drop = biggestDrop(steps)
    return (
        <ChartCard
            title="가입 퍼널"
            meta={`이 기간 가입 ${formatCount(funnel.signups)}명`}
            note={drop && `${drop.label} 단계에서 가장 많이 빠집니다 (${formatCount(drop.of)}명 중 ${formatCount(drop.value)}명 통과)`}
            table={funnel.signups > 0}
        >
            <Funnel title="가입 퍼널" steps={steps} noun="명" emptyText="이 기간에 가입한 회원이 없습니다" />
        </ChartCard>
    )
}

const SIGNUP_ORDER = ['PASSWORD', 'GOOGLE', 'NAVER', 'KAKAO']

export function SignupMethodsCard({ engagement }) {
    const methods = fixedParts(SIGNUP_ORDER, engagement.signupMethods, SIGNUP_METHOD_LABELS)
    const members = methods.reduce((sum, part) => sum + part.value, 0)
    return (
        <ChartCard title="가입 경로" meta="전체 회원" table={members > 0}>
            <Donut title="가입 경로" parts={methods} noun="명" emptyText="회원이 없습니다" />
        </ChartCard>
    )
}

export function PreferredGenresCard({ engagement, genreLabels }) {
    const genres = engagement.preferredGenres.map((item) => ({ ...item, label: genreLabels[item.key] ?? item.key }))
    return (
        <ChartCard title="선호 장르 상위 8" meta="전체 회원" table={false}>
            <BarList items={genres} noun="명" emptyText="선호 장르를 고른 회원이 없습니다" />
        </ChartCard>
    )
}
