import { useApiData } from '../../hooks/useApiData'
import { Avatar, Button, Card, CoverArt, ErrorNotice, Skeleton, UserLink } from '../ui'
import FollowButton from './FollowButton'

// 추천 카드는 프로필 링크 없이 근거(겹치는 장르, 최근 평가한 곡 표지)만 보여 주고 팔로우를 받음.
function SuggestionCard({ person, followed, onFollowChange }) {
    const genres = person.overlappingGenres || []
    const songs = person.recentSongs || []

    return (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={person.username} path={person.avatarPath} size={48} />
                <div className="min-w-0">
                    <UserLink userId={person.id} username={person.username} className="block truncate font-semibold text-mb-text hover:underline">
                        {person.username}
                    </UserLink>
                    <p className="truncate text-sm text-mb-text-2">
                        {genres.length > 0 ? `겹치는 장르 ${genres.join(', ')}` : person.bio || '최근 활동이 있는 사용자'}
                    </p>
                </div>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
                {songs.length > 0 && (
                    <ul className="flex gap-1.5" aria-label={`${person.username}이 최근 평가한 곡`}>
                        {songs.slice(0, 3).map((song) => (
                            <li key={song.songId} title={song.title}>
                                <CoverArt src={song.imageUrl?.replace('100x100', '200x200')} alt={song.title} size={44} />
                            </li>
                        ))}
                    </ul>
                )}
                <FollowButton userId={person.id} username={person.username} followed={followed} emphasis="quiet" onChange={(next) => onFollowChange?.(person.id, next)} />
            </div>
        </Card>
    )
}

// 추천이 없으면 empty를 그림(기본은 아무것도 안 그림). 부가 영역이라 오류도 짧게만 알림.
// title을 주면 제목과 함께 구역으로 그림. 응답이 오며 아래 내용이 밀리지 않도록 로딩 중에도 제목과 자리를 잡고, 추천이 비면 접음.
// followedFor는 같은 화면의 다른 목록에서 바꾼 팔로우 상태를 카드에 맞출 때 사용
export default function FollowSuggestions({ size = 5, onFollowChange, followedFor, empty = null, title, className = '' }) {
    const { data, state, retry } = useApiData(`/api/users/me/follow-suggestions?size=${size}`)

    if (state === 'loading') {
        const skeleton = <Skeleton height={76} borderRadius={8} count={title ? size : 3} className="mb-3" />
        if (!title) return <div className={className} aria-busy="true">{skeleton}</div>
        return (
            <section aria-label={title} aria-busy="true" className={className}>
                <h2 className="text-lg font-semibold text-mb-text">{title}</h2>
                <div className="mt-3">{skeleton}</div>
            </section>
        )
    }
    if (state === 'error') {
        return (
            <div className={`flex items-center gap-2 ${className}`}>
                <ErrorNotice>추천을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
            </div>
        )
    }
    if (!Array.isArray(data) || data.length === 0) return empty

    const cards = data.map((person) => (
        <li key={person.id}>
            <SuggestionCard person={person} followed={followedFor?.(person.id) ?? false} onFollowChange={onFollowChange} />
        </li>
    ))
    if (!title) return <ul className={`space-y-3 ${className}`}>{cards}</ul>
    return (
        <section aria-label={title} className={className}>
            <h2 className="text-lg font-semibold text-mb-text">{title}</h2>
            <ul className="mt-3 space-y-3">{cards}</ul>
        </section>
    )
}
