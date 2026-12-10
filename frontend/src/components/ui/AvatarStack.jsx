import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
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

// 곡에 리뷰를 남긴 최근 작성자를 겹쳐 보여 줌. 리뷰가 없으면 줄 자체를 그리지 않음.
// onOpen이 있으면 줄 전체가 평가자 목록(리뷰 탭)을 여는 단추. 이때 얼굴은 장식이라 프로필 링크·이름 툴팁 없음
// reviewsUrl은 곡·앨범의 리뷰 목록 주소(쿼리 없이)
export default function AvatarStack({ reviewsUrl, refreshKey, onOpen, className = '' }) {
    const { user } = useAuth()
    const [data, setData] = useState({ reviewsUrl: null, people: [], total: 0 })

    useEffect(() => {
        if (!reviewsUrl) return undefined
        let active = true
        api.get(`${reviewsUrl}?size=${SIZE}`)
            .then((response) => {
                if (!active) return
                setData({
                    reviewsUrl,
                    people: uniqueReviewers(response.data.content || []),
                    total: response.data.totalElements ?? 0,
                })
            })
            .catch((error) => logError('평가한 사람 목록을 불러오지 못했습니다.', error))
        return () => { active = false }
    }, [reviewsUrl, refreshKey])

    if (data.reviewsUrl !== reviewsUrl || data.people.length === 0) return null

    const rest = Math.max(0, data.total - data.people.length)

    if (onOpen) {
        return (
            <button
                type="button"
                onClick={onOpen}
                aria-label={`평가한 사람 ${data.total}명 모두 보기`}
                className={`mb-more group flex min-h-11 items-center gap-3 rounded-lg text-left ${className}`}
            >
                <span className="shrink-0 text-sm text-mb-text-2">평가한 사람</span>
                <span className="flex items-center" aria-hidden="true">
                    {data.people.map((person, index) => (
                        <Avatar
                            key={person.userId ?? `${person.username}-${index}`}
                            name={person.username}
                            path={person.avatarPath}
                            size={28}
                            className={`ring-2 ring-mb-bg ${index > 0 ? '-ml-2' : ''}`}
                        />
                    ))}
                </span>
                <span className="inline-flex items-center text-sm font-semibold text-mb-text group-hover:underline group-hover:underline-offset-4" aria-hidden="true">
                    {data.total}명
                    <ChevronRight className="mb-more-arrow h-4 w-4" />
                </span>
            </button>
        )
    }

    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <span className="shrink-0 text-sm text-mb-text-2">평가한 사람</span>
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
            {rest > 0 && <span className="text-sm text-mb-text-2">외 {rest}명</span>}
        </div>
    )
}
