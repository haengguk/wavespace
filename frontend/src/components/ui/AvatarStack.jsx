import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { isCanceled } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import Avatar from './Avatar'
import UserLink from './UserLink'

const Count = ({ value }) => <b className="font-semibold tabular-nums text-mb-text">{value.toLocaleString()}</b>

// 곡·앨범을 평가한 인원. 별점만 남긴 평가도 포함이라 글 리뷰만 보이는 리뷰 탭으로 잇지 않음.
// 이름은 내가 팔로우한 사람이 평가했을 때만. 모르는 사람 이름은 도움이 되지 않고, 바로 아래 인기 리뷰에 있는 사람은 두 번 나오게 됨.
// followedUrl은 팔로우한 평가자를 최근 순으로 주는 주소, total은 평가한 전체 인원.
// shownIds는 인기 리뷰에 이미 보이는 회원 번호로, 아직 모르면 null을 주어 이름이 바뀌어 보이지 않게 기다림.
// md 미만은 큰 평균 아래에 인원이 이미 있어, 보일 이름이 없으면 줄을 뺌
export default function AvatarStack({ followedUrl, total, shownIds, className = '' }) {
    const { user } = useAuth()
    const url = user ? followedUrl : null
    const [data, setData] = useState({ url: null, people: [] })

    useEffect(() => {
        if (!url) return undefined
        const controller = new AbortController()
        api.get(url, { signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setData({ url, people: response.data })
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('팔로우한 평가자를 불러오지 못했습니다.', error)
                setData((prev) => (prev.url === url ? prev : { url, people: [] }))
            })
        return () => controller.abort()
    }, [url, total])

    if (!total || (url && (data.url !== url || !shownIds))) return null

    const person = url ? data.people.find(({ id }) => !shownIds.includes(id)) : null
    if (!person) {
        return <p className={`hidden text-sm text-mb-text-2 md:block ${className}`}><Count value={total} />명이 평가했습니다</p>
    }

    const rest = Math.max(0, total - 1)

    return (
        <div className={`flex items-center gap-2 text-sm text-mb-text-2 ${className}`}>
            <UserLink decorative userId={person.id} username={person.username} className="shrink-0 rounded-full">
                <Avatar name={person.username} path={person.avatarPath} operator={person.operator} size={24} />
            </UserLink>
            {/* 좁은 화면은 한 줄로 두고 긴 이름만 말줄임. md부터는 평균 아래 200px 칸이라 이름 자리가 남지 않으므로 어절 단위로 줄바꿈 */}
            <div className="flex min-w-0 md:block md:break-keep md:[overflow-wrap:anywhere]">
                <span className="mb-hit-box min-w-0 truncate md:m-0 md:overflow-visible md:whitespace-normal md:p-0">
                    <UserLink userId={person.id} username={person.username} className="mb-hit font-semibold text-mb-text hover:underline">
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
