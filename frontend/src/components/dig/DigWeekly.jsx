import { Link } from 'react-router-dom'
import { formatRating } from '../../utils/rating'
import { previewTargetOf } from '../../utils/reviewPreview'
import PreviewButton from '../review/PreviewButton'
import { Button, CoverArt } from '../ui'
import StarIcon from '../ui/StarIcon'
import { focusOnMount } from './focusOnMount'
import { countWeekly, weeklyCountLine } from './weeklyDig'

const STATE_LABELS = {
    SAVED: '담음',
    SKIPPED: '넘김',
    RATED: '평가함',
    UNAVAILABLE: '미리듣기 없음',
    PENDING: '듣지 않음',
}

function previousLine({ total, saved, rated }) {
    if (saved === 0 && rated === 0) return `지난주에는 ${total}곡 중 담거나 평가한 곡이 없었습니다.`
    return `지난주에는 ${weeklyCountLine(total, saved, rated)}`
}

// 이번 주 시작 단추 아래 안내. 미리듣기가 없는 곡 수와 지난주 결과
export function WeeklyReadyNotes({ session }) {
    const { unavailable } = countWeekly(session.items ?? [])
    const { previous } = session
    if (unavailable === 0 && !previous) return null
    return (
        <>
            {unavailable > 0 && <p>그중 {unavailable}곡은 지금 미리듣기가 없어 들을 수 없습니다.</p>}
            {previous && <p>{previousLine(previous)}</p>}
        </>
    )
}

function WeeklySummaryRow({ item }) {
    const { song, state, rating } = item
    const previewTarget = state === 'UNAVAILABLE' ? null : previewTargetOf({ songItunesTrackId: song.itunesTrackId })
    const label = STATE_LABELS[state] ?? ''
    return (
        <li className="flex min-h-16 items-center gap-3 py-2">
            <CoverArt src={song.imageUrl} alt="" size={48} />
            {/* 640px 미만은 별점·상태가 곡명 칸을 70px까지 좁혀 곡명 아래 줄로 내림 */}
            <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0 sm:flex-1">
                    <Link to={`/songs/${song.itunesTrackId}`} className="mb-hit-box block truncate font-semibold text-mb-text hover:underline">{song.title}</Link>
                    <p className="truncate text-sm text-mb-text-2">{song.artist}</p>
                </div>
                {(rating > 0 || label) && (
                    <div className="flex items-center gap-2 text-sm sm:shrink-0 sm:gap-3">
                        {rating > 0 && (
                            <span className="flex shrink-0 items-center gap-1 font-semibold text-mb-text">
                                <StarIcon fill={1} className="h-3.5 w-3.5" />
                                <span className="sr-only">내 별점</span>
                                {formatRating(rating)}
                            </span>
                        )}
                        <span className={`shrink-0 ${state === 'SAVED' ? 'font-semibold text-mb-accent-text' : 'text-mb-text-2'}`}>
                            {label}
                        </span>
                    </div>
                )}
            </div>
            {previewTarget && <PreviewButton target={previewTarget} title={song.title} />}
        </li>
    )
}

// 이번 주 묶음을 다 들은 뒤의 결과. 한 주에 하나라 [한 번 더] 대신 내 취향 디깅으로 보냄.
// 탭을 열자마자 보이는 경우에는 탭에 있던 포커스를 옮기지 않음
export function WeeklySummary({ total, items, focus = false }) {
    const { saved, rated } = countWeekly(items)
    return (
        <section aria-labelledby="dig-weekly-summary-title" className="mb-fade-in">
            <div className="pb-5 pt-2">
                <h2
                    id="dig-weekly-summary-title"
                    ref={focus ? focusOnMount : undefined}
                    tabIndex={-1}
                    className="text-section font-bold text-mb-text focus:outline-none"
                >
                    이번 주 디깅을 모두 들었습니다.
                </h2>
                <p className="mt-1 text-body text-mb-text-2">{weeklyCountLine(total, saved, rated)}</p>
                <p className="mt-1 text-sm text-mb-text-2">다음 주간 디깅은 월요일에 준비됩니다.</p>
            </div>
            {items.length > 0 && (
                <ul className="divide-y divide-mb-border border-y border-mb-border">
                    {items.map((item) => <WeeklySummaryRow key={item.song.itunesTrackId} item={item} />)}
                </ul>
            )}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                <Button to="/dig" className="sm:flex-1">내 취향으로 더 디깅하기</Button>
                <Button variant="secondary" to="/dig/saved" className="sm:flex-1">담은 곡 보기</Button>
            </div>
        </section>
    )
}
