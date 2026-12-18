import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { toDigQueueItem } from '../../api/dig'
import { PlayerBufferingContext, usePlayer, usePlayerBuffering, usePlayerProgress } from '../../context/playerState'
import { formatAverage } from '../../utils/rating'
import { AppleMusicLink, ArtistLink, CoverArt, ErrorNotice, PlayButton, PreviewCredit, UserLink } from '../ui'
import StarIcon from '../ui/StarIcon'
import { digReasonParts } from './digReason'
import { largeCover } from './largeCover'
import { genreLabel } from '../../utils/genreLabel'

const PREVIEW_S = 30
const KEY_SEEK_S = 5

const formatTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds || 0))
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// 앞 카드의 재생 영역. 재생 위치 구독은 이 부분만 다시 그림
function DigCardPlayback({ card, leaving }) {
    const player = usePlayer()
    const progress = usePlayerProgress()
    const buffering = usePlayerBuffering()
    const id = String(card.song.itunesTrackId)
    const loaded = player.isCurrent(id)
    const mine = progress.id === id
    const live = {
        current: loaded,
        playing: loaded && player.playing,
        buffering,
        error: loaded ? player.error : '',
        position: mine ? progress.current : 0,
        duration: mine && progress.duration > 0 ? progress.duration : PREVIEW_S,
    }
    // 놓는 순간 다음 곡이 재생되므로, 떠나는 동안은 마지막으로 보인 시간과 단추 모양을 유지
    const [kept, setKept] = useState(live)
    if (!leaving && Object.keys(live).some((key) => live[key] !== kept[key])) setKept(live)
    const { current, playing, error, position, duration, buffering: waiting } = leaving ? kept : live
    const fill = Math.min(position / duration, 1)

    const togglePlay = () => {
        if (current) player.toggle()
        else player.play([toDigQueueItem(card)], 0, { hideBar: true })
    }

    // 방향키는 5초씩 이동. 카드 판단 단축키(←·→)는 이 막대에 포커스가 있으면 동작하지 않음
    const handleSeekKey = (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        if (!current) return
        const delta = event.key === 'ArrowRight' ? KEY_SEEK_S : -KEY_SEEK_S
        player.seek(Math.min(Math.max(position + delta, 0), duration))
    }

    return (
        <div className="mt-3">
            <div className="flex items-center gap-3">
                <PlayerBufferingContext.Provider value={waiting}>
                    <PlayButton
                        playing={playing}
                        loaded={current}
                        onClick={togglePlay}
                        aria-label={playing ? `${card.song.title} 일시정지` : `${card.song.title} 재생`}
                    />
                </PlayerBufferingContext.Provider>
                <input
                    type="range"
                    min={0}
                    max={duration}
                    step="any"
                    value={Math.min(position, duration)}
                    onChange={(event) => {
                        if (current) player.seek(Number(event.target.value))
                    }}
                    onKeyDown={handleSeekKey}
                    disabled={!current}
                    aria-label="재생 위치"
                    aria-valuetext={`${formatTime(position)} / ${formatTime(duration)}`}
                    style={{ '--mb-range-fill': `${fill * 100}%` }}
                    className="mb-range min-w-0 flex-1"
                />
                <span className="w-[4.75rem] shrink-0 text-right text-sm text-mb-text-2">
                    {formatTime(position)} / {formatTime(duration)}
                </span>
            </div>
            {error && <ErrorNotice className="mt-2">{error}</ErrorNotice>}
        </div>
    )
}

// 디깅 카드 한 장. 맨 앞(depth 0)만 재생 조작을 그리고 뒤 카드는 생김새만 보여 줌. leaving은 판단이 끝나 빠져나가는 중.
// 다음 카드의 커버까지 먼저 받아 두고, 거의 가려지는 세 번째 카드만 그림자를 뺌
export default function DigCard({ card, depth = 0, leaving = false, picked = false, weekly = false }) {
    const front = depth === 0
    const { song } = card
    const reason = digReasonParts(card, { picked, weekly })
    const meta = [song.releaseYear || null, genreLabel(song.genre) || null].filter(Boolean).join(' · ')

    return (
        <article
            aria-label={front ? `${song.title}, ${song.artist}` : undefined}
            className="flex h-full flex-col rounded-[18px] bg-mb-surface p-3 ring-1 ring-black/[0.08] sm:p-5"
        >
            <CoverArt
                src={largeCover(song.imageUrl)}
                alt=""
                priority={depth < 2}
                shadow={depth > 1 ? 'shadow-none' : undefined}
                className="mx-auto w-full max-w-[clamp(6rem,calc(100dvh-29.25rem-var(--mb-bottom-nav-h)),20rem)] md:max-w-[clamp(9.5rem,calc(100dvh-34.5rem-var(--mb-bottom-nav-h)),20rem)]"
            />
            <div className="mt-3 min-w-0">
                <h2 className="mb-hit-box truncate text-lead font-bold text-mb-text">
                    {front ? <Link to={`/songs/${song.itunesTrackId}`} className="mb-hit hover:underline">{song.title}</Link> : song.title}
                </h2>
                {/* 평가가 있는 곡도 카드 높이가 같도록 별점은 아티스트 줄 오른쪽에 */}
                <div className="mt-0.5 flex items-baseline gap-3">
                    <p className="mb-hit-line min-w-0 flex-1 truncate text-body text-mb-text-2">
                        {front ? <ArtistLink name={song.artist} itunesArtistId={song.itunesArtistId} /> : song.artist}
                        {meta && <span> · {meta}</span>}
                    </p>
                    {song.reviewCount > 0 && (
                        <p className="flex shrink-0 items-center gap-1 self-center text-sm text-mb-text-2">
                            <StarIcon fill={1} className="h-3.5 w-3.5" />
                            <span>{formatAverage(song.averageRating)} · 평가 {song.reviewCount}</span>
                        </p>
                    )}
                </div>
            </div>
            {reason.length > 0 && (
                <p className="mt-2 line-clamp-2 rounded-md bg-mb-surface-2 px-3 py-1.5 text-sm text-mb-text-2">
                    {/* 사람 이름·리스트 제목은 앞 카드에서만 링크. 뒤 카드는 생김새만 */}
                    {reason.map((part, index) => (
                        <Fragment key={index}>
                            {typeof part === 'string' ? part : part.listId != null ? (
                                front ? (
                                    <Link to={`/lists/${part.listId}`} className="font-semibold text-mb-text hover:underline">
                                        {part.title}
                                    </Link>
                                ) : part.title
                            ) : front ? (
                                <UserLink userId={part.userId} username={part.username} className="font-semibold text-mb-text hover:underline">
                                    {part.username}
                                </UserLink>
                            ) : part.username}
                        </Fragment>
                    ))}
                </p>
            )}
            {front && <DigCardPlayback card={card} leaving={leaving} />}
            {/* 스토어 주소가 없는 곡에서 판단 단추가 움직이지 않도록 Apple 배지의 눌림 높이(44px)만큼 늘 자리 확보.
                재생 줄이 없는 뒤 카드도 같은 자리가 되게 바닥에 붙이고, 배지 아래 빈 8px은 카드 안쪽 여백과 겹침 */}
            <div className="-mb-2 mt-auto flex min-h-11 items-center justify-between gap-3">
                <PreviewCredit />
                <AppleMusicLink href={song.storeUrl} className="shrink-0" />
            </div>
        </article>
    )
}
