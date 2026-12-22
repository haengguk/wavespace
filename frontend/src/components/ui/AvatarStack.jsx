import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import { WITHDRAWN_NAME } from '../../utils/userName'
import Avatar from './Avatar'
import UserLink from './UserLink'

// 탈퇴한 사람이 맨 앞이어도 대표를 찾을 수 있게 몇 명 더 받음
const SIZE = 5

const latestMember = (reviews) => reviews.find((review) => review.userId && review.username && review.username !== WITHDRAWN_NAME) ?? null

const Count = ({ value }) => <b className="font-semibold tabular-nums text-mb-text">{value.toLocaleString()}</b>

// 곡·앨범을 가장 최근에 평가한 회원 한 명과 나머지 인원. 별점만 남긴 평가도 포함이라 글 리뷰만 보이는 리뷰 탭으로 잇지 않음.
// 평가가 없으면 줄 자체를 그리지 않음. reviewsUrl은 곡·앨범의 리뷰 목록 주소(쿼리 없이, 기본 정렬이 최신순)
export default function AvatarStack({ reviewsUrl, refreshKey, className = '' }) {
    const [data, setData] = useState({ reviewsUrl: null, person: null, total: 0 })

    useEffect(() => {
        if (!reviewsUrl) return undefined
        const controller = new AbortController()
        api.get(`${reviewsUrl}?size=${SIZE}`, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setData({
                    reviewsUrl,
                    person: latestMember(response.data.content || []),
                    total: response.data.totalElements ?? 0,
                })
            })
            .catch((error) => {
                if (!isCanceled(error, controller.signal)) logError('평가한 사람 목록을 불러오지 못했습니다.', error)
            })
        return () => controller.abort()
    }, [reviewsUrl, refreshKey])

    const { person, total } = data
    if (data.reviewsUrl !== reviewsUrl || total === 0) return null

    if (!person) {
        return <p className={`text-sm text-mb-text-2 ${className}`}><Count value={total} />명이 평가했습니다</p>
    }

    const rest = Math.max(0, total - 1)

    return (
        <div className={`flex items-center gap-2 text-sm text-mb-text-2 ${className}`}>
            <UserLink decorative userId={person.userId} username={person.username} className="shrink-0 rounded-full">
                <Avatar name={person.username} path={person.avatarPath} operator={person.operator} size={24} />
            </UserLink>
            {/* 좁은 화면은 한 줄로 두고 긴 이름만 말줄임. md부터는 평균 아래 200px 칸이라 이름 자리가 남지 않으므로 어절 단위로 줄바꿈 */}
            <div className="flex min-w-0 md:block md:break-keep md:[overflow-wrap:anywhere]">
                <span className="mb-hit-box min-w-0 truncate md:m-0 md:overflow-visible md:whitespace-normal md:p-0">
                    <UserLink userId={person.userId} username={person.username} className="mb-hit font-semibold text-mb-text hover:underline">
                        {person.username}
                    </UserLink>
                </span>
                <span className="shrink-0">
                    님{rest > 0 ? <> 외 <Count value={rest} />명이</> : '이'} 평가했습니다
                </span>
            </div>
        </div>
    )
}
