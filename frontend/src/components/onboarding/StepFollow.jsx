import { useState } from 'react'
import { House, MessageSquareText, Star } from 'lucide-react'
import FollowButton from '../follow/FollowButton'
import { suggestionReason } from '../follow/suggestionReason'
import { Avatar, Button, CoverArt, ErrorNotice, Skeleton, UserLink } from '../ui'
import { coverAt } from '../../utils/coverUrl'

export const SUGGESTION_COUNT = 6

// 커버(--cover)는 카드 줄 수로 나눈 화면 높이에서 이름·이유 줄(124px)을 뺀 만큼 커짐. 카드가 좁으면 폭의 3분의 1까지만
const GRID = 'grid grid-cols-1 gap-3 [--cover:64px] sm:grid-cols-2 lg:[--cover:clamp(56px,calc((100dvh-var(--mb-player-h)-192px)/3-124px),116px)] 2xl:grid-cols-3 2xl:[--cover:clamp(64px,calc((100dvh-var(--mb-player-h)-180px)/2-124px),116px)]'
const COVER_SLOTS = 3

// 추천 이유는 이름 옆이 아니라 카드 폭을 다 쓰는 다음 줄에 두어, 1024px의 좁은 두 열에서도 장르 이름이 잘리지 않음
function PersonCard({ person, followed, onFollowChange }) {
    const songs = (person.recentSongs || []).slice(0, COVER_SLOTS)
    return (
        <li className="mb-tile flex min-w-0 flex-col p-4">
            <div className="flex items-center gap-3">
                <Avatar name={person.username} path={person.avatarPath} size={44} />
                <p className="mb-hit-box min-w-0 flex-1 truncate">
                    <UserLink userId={person.id} username={person.username} className="mb-hit font-semibold text-mb-text hover:underline">
                        {person.username}
                    </UserLink>
                </p>
                <FollowButton userId={person.id} username={person.username} followed={followed} emphasis="quiet" size="sm" className="!min-w-[76px]" onChange={onFollowChange} />
            </div>
            <p className="mt-2.5 line-clamp-2 text-sm text-mb-text-2">{suggestionReason(person)}</p>
            <div className="mt-3 flex min-h-[var(--cover)] flex-1 items-end">
                {songs.length > 0 ? (
                    <ul className="flex w-full gap-2" aria-label={`${person.username}님이 최근 평가한 곡`}>
                        {songs.map((song) => (
                            <li key={song.songId} title={song.title} className="min-w-0 flex-1 max-w-[var(--cover)]">
                                <CoverArt src={coverAt(song.imageUrl, 300)} alt={song.title} shadow="" className="w-full" />
                            </li>
                        ))}
                    </ul>
                ) : <p className="text-sm text-mb-text-2">아직 평가한 곡이 없습니다.</p>}
            </div>
        </li>
    )
}

// 아직 추천할 회원이 없을 때. 회원이 있는 것처럼 꾸미지 않고, 사람을 만나게 되는 길과 지금 할 수 있는 일만 안내
const WAYS = [
    { icon: Star, title: '평가할수록 잘 찾습니다', text: '같은 아티스트를 평가한 사람이 생기면 별점을 견주어 취향이 닮은 회원을 찾아 드립니다.' },
    { icon: House, title: '추천은 홈에 나타납니다', text: '활동하는 회원이 생기면 홈과 회원 화면에서 추천해 드립니다.' },
    { icon: MessageSquareText, title: '글에서 바로 팔로우할 수 있습니다', text: '리뷰나 커뮤니티 글에서 이름을 누르면 프로필로 이어집니다.' },
]

function Way({ way }) {
    const Icon = way.icon
    return (
        <li className="flex gap-4 border-b border-mb-border py-5 last:border-b-0 lg:gap-6 lg:py-[clamp(18px,3.2dvh,30px)]">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-mb-text lg:h-7 lg:w-7" aria-hidden="true" />
            <div className="min-w-0">
                <p className="font-semibold text-mb-text lg:text-section">{way.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-mb-text-2 lg:mt-1.5 lg:text-lead">{way.text}</p>
            </div>
        </li>
    )
}

// 1024px부터는 다른 단계처럼 작업 영역 폭을 다 쓰고 글자를 키움. 휴대폰 크기 그대로면 넓은 흰 바탕 가운데 작게 떠 읽기 어려움
function NoSuggestions({ hasRated, onRateMore }) {
    return (
        <section aria-labelledby="onboarding-no-people" className="max-w-[880px] lg:max-w-none">
            <h2 id="onboarding-no-people" className="text-section font-bold text-mb-text lg:text-headline">사람은 이렇게 만나게 됩니다</h2>
            <ul className="mb-tile mt-4 px-5 sm:px-6 lg:mt-6 lg:px-8">
                {WAYS.map((way) => <Way key={way.title} way={way} />)}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 lg:mt-6">
                <Button variant="secondary" onClick={onRateMore}>{hasRated ? '곡 더 평가하기' : '곡 평가하기'}</Button>
                <p className="text-sm text-mb-text-2 lg:text-body">바로 마치려면 아래 ‘건너뛰기’를 눌러 주세요.</p>
            </div>
        </section>
    )
}

// suggestions: 추천 응답(useApiData), followed: 이 화면에서 팔로우한 사람(최근 것이 앞).
// 서버는 이미 팔로우한 사람을 추천에서 빼므로, 다시 들어왔을 때는 앞서 팔로우한 사람을 맨 앞에 붙여 취소도 할 수 있게 함
export default function StepFollow({ suggestions, followed, hasRated, onFollowChange, onRateMore }) {
    const [pinned] = useState(followed)
    const { data, state, retry } = suggestions

    if (state === 'loading') {
        return (
            <div aria-busy="true" className={GRID}>
                {Array.from({ length: SUGGESTION_COUNT }, (_, index) => <Skeleton key={index} height={188} borderRadius={18} />)}
            </div>
        )
    }
    if (state === 'error') {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>추천을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
            </div>
        )
    }

    const fresh = (Array.isArray(data) ? data : []).filter((person) => !pinned.some((kept) => kept.id === person.id))
    const people = [...pinned, ...fresh].slice(0, Math.max(SUGGESTION_COUNT, pinned.length))
    if (people.length === 0) return <NoSuggestions hasRated={hasRated} onRateMore={onRateMore} />

    return (
        <ul aria-label="추천 회원" className={GRID}>
            {people.map((person) => (
                <PersonCard
                    key={person.id}
                    person={person}
                    followed={followed.some((kept) => kept.id === person.id)}
                    onFollowChange={(next) => onFollowChange(person, next)}
                />
            ))}
        </ul>
    )
}
