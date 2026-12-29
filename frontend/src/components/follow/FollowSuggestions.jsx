import { useApiData } from '../../hooks/useApiData'
import { Avatar, Button, CoverArt, ErrorNotice, SectionHeader, Skeleton, UserLink } from '../ui'
import { ROW_RULE } from '../ui/rowClass'
import { coverAt } from '../../utils/coverUrl'
import FollowButton from './FollowButton'
import { suggestionReason } from './suggestionReason'

const GRID = 'grid min-h-[72px] grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 py-3 sm:grid-cols-[48px_minmax(0,1fr)_auto_auto] sm:gap-x-4 lg:gap-x-6'
const COVER_SLOTS = 3

// 추천 한 줄. 근거(취향 일치나 겹치는 장르, 최근 평가한 곡 표지)와 팔로우. 휴대폰은 줄이 길어지지 않도록 표지를 뺌
function SuggestionRow({ person, followed, onFollowChange }) {
    const songs = (person.recentSongs || []).slice(0, COVER_SLOTS)

    return (
        <li className={`${ROW_RULE} ${GRID}`}>
            <Avatar name={person.username} path={person.avatarPath} size={48} />
            <div className="min-w-0">
                <p className="mb-hit-box truncate">
                    <UserLink userId={person.id} username={person.username} className="mb-hit font-semibold text-mb-text hover:underline">
                        {person.username}
                    </UserLink>
                </p>
                <p className="truncate text-sm text-mb-text-2">{suggestionReason(person)}</p>
            </div>
            <ul className="hidden gap-1.5 sm:flex" aria-label={songs.length > 0 ? `${person.username}님이 최근 평가한 곡` : undefined}>
                {songs.map((song) => (
                    <li key={song.songId} title={song.title}>
                        <CoverArt src={coverAt(song.imageUrl, 200)} alt={song.title} size={44} />
                    </li>
                ))}
            </ul>
            <FollowButton userId={person.id} username={person.username} followed={followed} emphasis="quiet" size="sm" className="max-md:min-w-[76px]" onChange={(next) => onFollowChange?.(person.id, next)} />
        </li>
    )
}

function SuggestionSkeleton({ rows }) {
    return (
        <div className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: rows }, (_, index) => (
                <div key={index} className={GRID}>
                    <Skeleton circle width={48} height={48} />
                    <div className="min-w-0">
                        <Skeleton height={18} width="35%" />
                        <Skeleton height={14} width="60%" />
                    </div>
                </div>
            ))}
        </div>
    )
}

// 추천이 없으면 empty를 그림(기본은 아무것도 안 그림). 부가 영역이라 오류도 짧게만 알림.
// title을 주면 제목과 함께 구역으로 그림. 응답이 오며 아래 내용이 밀리지 않도록 로딩 중에도 제목과 자리를 잡고, 추천이 비면 접음.
// followedFor는 같은 화면의 다른 목록에서 바꾼 팔로우 상태를 줄에 맞출 때 사용
export default function FollowSuggestions({ size = 5, onFollowChange, followedFor, empty = null, title, className = '' }) {
    const { data, state, retry } = useApiData(`/api/users/me/follow-suggestions?size=${size}`)

    if (state === 'loading') {
        const skeleton = <SuggestionSkeleton rows={title ? size : 3} />
        if (!title) return <div className={className} aria-busy="true">{skeleton}</div>
        return (
            <section aria-label={title} aria-busy="true" className={className}>
                <SectionHeader small title={title} />
                {skeleton}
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

    const rows = data.map((person) => (
        <SuggestionRow key={person.id} person={person} followed={followedFor?.(person.id) ?? false} onFollowChange={onFollowChange} />
    ))
    if (!title) return <ul className={className}>{rows}</ul>
    return (
        <section aria-label={title} className={className}>
            <SectionHeader small title={title} />
            <ul>{rows}</ul>
        </section>
    )
}
