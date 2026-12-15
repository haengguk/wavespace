import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { isCanceled } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import { WITHDRAWN_NAME } from '../../utils/userName'
import Avatar from './Avatar'

const SIZE = 5

const uniqueReviewers = (reviews) => {
    const seen = new Set()
    return reviews
        .filter((review) => {
            const key = review.userId ?? `name:${review.username}`
            if (seen.has(key)) return false
            seen.add(key)
            return true
        })
        .map((review) => ({ userId: review.userId, username: review.username || WITHDRAWN_NAME, avatarPath: review.avatarPath }))
}

// 곡·앨범을 평가한 최근 회원을 겹쳐 보여 줌. 별점만 남긴 평가도 포함이라 글 리뷰만 보이는 리뷰 탭으로 잇지 않음. 평가가 없으면 줄 자체를 그리지 않음.
// reviewsUrl은 곡·앨범의 리뷰 목록 주소(쿼리 없이)
export default function AvatarStack({ reviewsUrl, refreshKey, className = '' }) {
    const { user } = useAuth()
    const [data, setData] = useState({ reviewsUrl: null, people: [], total: 0 })

    useEffect(() => {
        if (!reviewsUrl) return undefined
        const controller = new AbortController()
        api.get(`${reviewsUrl}?size=${SIZE}`, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setData({
                    reviewsUrl,
                    people: uniqueReviewers(response.data.content || []),
                    total: response.data.totalElements ?? 0,
                })
            })
            .catch((error) => {
                if (!isCanceled(error, controller.signal)) logError('평가한 사람 목록을 불러오지 못했습니다.', error)
            })
        return () => controller.abort()
    }, [reviewsUrl, refreshKey])

    if (data.reviewsUrl !== reviewsUrl || data.people.length === 0) return null

    const rest = Math.max(0, data.total - data.people.length)

    return (
        // 칸이 좁으면 이름표와 얼굴 사이에서만 줄을 바꾸고, 얼굴과 '외 N명'은 한 묶음으로 유지
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${className}`}>
            <span className="shrink-0 text-sm text-mb-text-2">평가한 사람</span>
            <div className="flex items-center gap-3">
                <ul className="flex items-center">
                    {data.people.map((person, index) => {
                        const linked = person.userId && person.username !== WITHDRAWN_NAME
                        const to = user?.username === person.username ? '/profile' : `/users/${person.userId}`
                        const face = <Avatar name={person.username} path={person.avatarPath} size={28} className="ring-2 ring-mb-bg" />
                        return (
                            <li key={person.userId ?? `${person.username}-${index}`} className={`mb-stack-item relative ${index > 0 ? '-ml-2 [@media(pointer:coarse)]:-ml-1' : ''}`}>
                                {linked ? (
                                    <Link to={to} aria-label={`${person.username} 프로필`} className="block rounded-full">{face}</Link>
                                ) : (
                                    <span role="img" aria-label={person.username} className="block">{face}</span>
                                )}
                                <span
                                    aria-hidden="true"
                                    className="mb-stack-tip pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 h-6 -translate-x-1/2 whitespace-nowrap rounded-md bg-mb-text px-2 text-sm leading-6 text-white"
                                >
                                    {person.username}
                                </span>
                            </li>
                        )
                    })}
                </ul>
                {rest > 0 && <span className="whitespace-nowrap text-sm text-mb-text-2">외 {rest}명</span>}
            </div>
        </div>
    )
}
