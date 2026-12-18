import { Link } from 'react-router-dom'
import { toDigQueueItem } from '../../api/dig'
import { usePlayer } from '../../context/playerState'
import { formatRating } from '../../utils/rating'
import { Button, CoverArt, PlayButton } from '../ui'
import { focusOnMount } from './focusOnMount'
import StarIcon from '../ui/StarIcon'

function summaryLine(total, saved, rated) {
    if (saved === 0 && rated === 0) return `${total}곡을 모두 넘겼습니다.`
    if (rated === 0) return `${total}곡 중 ${saved}곡을 담았습니다.`
    if (saved === 0) return `${total}곡 중 ${rated}곡을 평가했습니다.`
    return `${total}곡 중 ${saved}곡을 담고 ${rated}곡을 평가했습니다.`
}

// 추천의 출발점이 되는 별점. 서버의 씨앗 기준(4점 이상)과 같음
const SEED_RATING = 4

// 이번 판이 다음 추천에 어떻게 쓰이는지. 낮은 별점은 추천에 쓰이지 않아 반영한다고 하지 않음
function reflectLine(saved, rated, liked) {
    if (saved > 0 && liked > 0) return '담은 곡과 높게 평가한 곡을 앞으로의 디깅에 반영합니다.'
    if (saved > 0) return '담은 곡을 앞으로의 디깅에 반영합니다.'
    if (liked > 0) return '높게 평가한 곡을 앞으로의 디깅에 반영합니다.'
    return rated > 0 ? '좋아하는 곡에 별점을 남길수록 디깅이 내 취향에 가까워집니다.' : ''
}

function DigSummaryRow({ entry }) {
    const player = usePlayer()
    const { song } = entry.card
    const id = String(song.itunesTrackId)
    const current = player.isCurrent(id)
    const playing = current && player.playing

    const togglePlay = () => {
        if (current) player.toggle()
        else player.play([toDigQueueItem(entry.card)], 0, { hideBar: true })
    }

    return (
        <li className="flex min-h-16 items-center gap-3 py-2">
            <CoverArt src={song.imageUrl} alt="" size={48} />
            <div className="min-w-0 flex-1">
                <Link to={`/songs/${song.itunesTrackId}`} className="mb-hit-box block truncate font-semibold text-mb-text hover:underline">{song.title}</Link>
                <p className="truncate text-sm text-mb-text-2">{song.artist}</p>
            </div>
            {entry.action === 'RATE' && entry.rating > 0 && (
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-mb-text">
                    <StarIcon fill={1} className="h-3.5 w-3.5" />
                    <span className="sr-only">내 별점</span>
                    {formatRating(entry.rating)}
                </span>
            )}
            <PlayButton
                playing={playing}
                loaded={current}
                onClick={togglePlay}
                aria-label={playing ? `${song.title} 일시정지` : `${song.title} 미리듣기`}
            />
        </li>
    )
}

// 한 판이 끝난 뒤 결과. 담은 곡과 평가한 곡만 다시 들어 볼 수 있게 모음.
// onChangePick이 있으면 같은 조건으로 한 번 더 듣는 대신 조건 선택 화면으로 돌아가는 길.
// reflectsSaves는 담은 곡과 별점이 이후 추천에 반영되는 판인지. 아티스트 화면에서 시작한 판은 고른 아티스트가 기준이라 제외.
// 처음 보는 아티스트는 곡을 모으는 데 몇 분 걸려 바로 다음 판을 약속하지 않음
export default function DigSummary({ total, judgments, reflectsSaves = false, onAgain, onChangePick = null }) {
    const kept = judgments.filter((entry) => entry.action !== 'SKIP')
    const saved = kept.filter((entry) => entry.action === 'SAVE').length
    const rated = kept.length - saved
    const liked = kept.filter((entry) => entry.action === 'RATE' && entry.rating >= SEED_RATING).length
    const reflect = reflectsSaves ? reflectLine(saved, rated, liked) : ''

    return (
        <section aria-labelledby="dig-summary-title" className="mb-fade-in">
            <div className="pb-5 pt-2">
                <h2 id="dig-summary-title" ref={focusOnMount} tabIndex={-1} className="text-section font-bold text-mb-text focus:outline-none">{summaryLine(total, saved, rated)}</h2>
                {kept.length === 0 && (
                    <p className="mt-1 text-body text-mb-text-2">다시 시작하면 지금 넘긴 곡을 빼고 새로 추천합니다.</p>
                )}
                {reflect && <p className="mt-1 text-body text-mb-text-2">{reflect}</p>}
            </div>
            {kept.length > 0 && (
                <ul className="mb-5 divide-y divide-mb-border border-y border-mb-border">
                    {kept.map((entry) => <DigSummaryRow key={entry.card.song.itunesTrackId} entry={entry} />)}
                </ul>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
                <Button onClick={onAgain} className="sm:flex-1">한 번 더</Button>
                <Button variant="secondary" to="/dig/saved" className="sm:flex-1">담은 곡 보기</Button>
            </div>
            {onChangePick && <Button variant="ghost" onClick={onChangePick} className="mt-2 w-full">조건 바꾸기</Button>}
        </section>
    )
}
