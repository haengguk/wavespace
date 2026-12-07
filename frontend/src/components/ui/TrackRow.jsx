import { Link } from 'react-router-dom'
import { Play, Pause, Star } from 'lucide-react'
import ArtistLink from './ArtistLink'
import NowPlayingBars from './NowPlayingBars'

function formatDuration(ms) {
    if (!ms) return ''
    const total = Math.round(ms / 1000)
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// artist 자리에 앨범 이름을 넣는 화면도 있어 artistTo를 준 경우만 아티스트 링크
export default function TrackRow({
    index,
    to,
    title,
    artist,
    artistTo,
    durationMs,
    averageRating,
    reviewCount,
    previewUrl,
    loaded = false,
    playing = false,
    onPreview,
    previewAction,
    current = false,
    compact = false,
}) {
    return (
        <div
            aria-current={current ? 'true' : undefined}
            className={`relative flex min-h-12 items-center gap-3 px-4 py-2 ${current ? 'bg-mb-accent-soft' : to ? 'hover:bg-mb-surface-2' : ''}`}
        >
            {index !== undefined && <span className="w-6 shrink-0 text-right text-sm text-mb-text-2">{index}</span>}
            <div className="min-w-0 flex-1">
                {to ? (
                    <Link to={to} className="block truncate font-semibold text-mb-text after:absolute after:inset-0 hover:underline">{title}</Link>
                ) : (
                    <p className={`truncate font-semibold ${current ? 'text-mb-accent-text' : 'text-mb-text'}`}>{title}</p>
                )}
                {artist && (
                    <p className="truncate text-sm text-mb-text-2">
                        {artistTo ? <ArtistLink name={artist} to={artistTo} /> : artist}
                    </p>
                )}
            </div>
            {/* 사이드바처럼 좁은 곳에서는 제목 폭 확보를 위해 재생 시간 생략 */}
            {!compact && <span className="hidden w-12 shrink-0 text-right text-sm text-mb-text-2 sm:block">{formatDuration(durationMs)}</span>}
            {/* 재생 중인 곡은 파형 막대, 그 위에 올리면 일시정지 아이콘. 플레이어에 올라 있지만 멈춘 곡은 코발트 재생 아이콘 */}
            {onPreview && (
                <button
                    type="button"
                    onClick={onPreview}
                    disabled={!previewUrl}
                    aria-label={!previewUrl ? `${title} 미리듣기 없음` : playing ? `${title} 일시정지` : `${title} 미리듣기`}
                    className={`group/play mb-press relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-mb-surface-2 disabled:opacity-40 disabled:hover:bg-transparent ${loaded ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'}`}
                >
                    {playing ? (
                        <>
                            <NowPlayingBars className="group-hover/play:hidden" />
                            <Pause className="hidden h-4 w-4 fill-current group-hover/play:block" aria-hidden="true" />
                        </>
                    ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                    )}
                </button>
            )}
            {/* 미리듣기 주소를 미리 모르는 목록용. 누를 때 조회하는 단추를 재생 단추 자리에 */}
            {!onPreview && previewAction}
            {reviewCount !== undefined && (
                <span className={`flex shrink-0 items-center justify-end gap-1 text-sm ${compact ? '' : 'w-[5.5rem]'}`}>
                    {reviewCount > 0 && (
                        <>
                            <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                            <span className="font-semibold text-mb-text">
                                {Number(averageRating || 0).toFixed(1)}
                                {!compact && <span className="font-normal text-mb-text-2"> / 5</span>}
                            </span>
                        </>
                    )}
                </span>
            )}
        </div>
    )
}
