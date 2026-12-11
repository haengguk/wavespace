import { Link } from 'react-router-dom'
import { MoreHorizontal, Star } from 'lucide-react'
import { formatAverage } from '../../utils/rating'
import { releaseTitle } from '../../utils/release'
import { formatTrackTime } from '../../utils/trackTime'
import { CoverArt, RoundButton } from '../ui'
import SongPreviewButton from './SongPreviewButton'

// 애플 뮤직 Top Songs처럼 번호 대신 커버로 시작하는 한 줄. 줄 전체가 곡 링크이고 재생·앨범·메뉴만 그 위층.
// 위 헤어라인은 줄마다 하나(::before), 마지막 줄만 아래에도 하나. 올린 줄은 위아래 선을 감춰 둥근 면이 선에 잘려 보이지 않게 함
const ROW = [
    'group relative -mx-2 flex min-h-[60px] items-center gap-3 rounded-[10px] px-2 py-2 hover:bg-mb-surface-2',
    'md:grid md:grid-cols-[44px_minmax(0,5fr)_minmax(0,4fr)_48px_48px_44px] md:gap-x-4',
    "before:pointer-events-none before:absolute before:inset-x-2 before:top-0 before:h-px before:bg-mb-border before:content-['']",
    "last:after:pointer-events-none last:after:absolute last:after:inset-x-2 last:after:bottom-0 last:after:h-px last:after:bg-mb-border last:after:content-['']",
    // ::after는 마지막 줄에만. 다른 줄에서 건드리면 빈 격자 칸이 생겨 올린 줄이 커짐
    'hover:before:opacity-0 last:hover:after:opacity-0 [li:hover+&]:before:opacity-0',
].join(' ')

const ROW_LINK = "block truncate font-semibold text-mb-text after:absolute after:inset-0 after:rounded-[10px] after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-mb-accent"

export default function ArtistSongRow({ song, preview, onMenu }) {
    const { title, album, itunesCollectionId, releaseYear, averageRating, reviewCount, durationMs } = song
    return (
        <li className={ROW}>
            <span className="relative h-11 w-11 shrink-0">
                <CoverArt src={song.imageUrl} alt="" size={44} />
                <SongPreviewButton song={song} preview={preview} variant="cover" />
            </span>
            {/* 좁은 화면은 제목 아래 앨범(줄 링크에 덮여 글자로만), md부터는 묶음을 풀어 두 칸 */}
            <div className="min-w-0 flex-1 md:contents">
                <Link to={`/songs/${song.itunesTrackId || song.id}`} className={ROW_LINK}>{title}</Link>
                <p className="truncate text-sm text-mb-text-2">
                    {album && (itunesCollectionId
                        ? <Link to={`/albums/${itunesCollectionId}`} className="hover:text-mb-text hover:underline md:relative md:z-10">{releaseTitle(album)}</Link>
                        : releaseTitle(album))}
                    {album && releaseYear ? ' · ' : ''}
                    {releaseYear}
                </p>
            </div>
            {/* md부터는 평가가 없어도 칸을 비워 두어 세로줄을 맞춤 */}
            <span className={`shrink-0 items-center justify-end gap-1 text-sm font-semibold text-mb-text ${reviewCount > 0 ? 'flex' : 'hidden md:flex'}`}>
                {reviewCount > 0 && (
                    <>
                        <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                        <span className="sr-only">평균 평점 </span>
                        {formatAverage(averageRating)}
                    </>
                )}
            </span>
            <span className="hidden text-right text-sm text-mb-text-2 md:block">{formatTrackTime(durationMs)}</span>
            <span className="relative z-10 -mr-2 shrink-0 md:mr-0">
                <RoundButton tone="plain" label={`${title} 더 보기`} tooltip="더 보기" aria-haspopup="dialog" onClick={onMenu}>
                    <MoreHorizontal aria-hidden="true" />
                </RoundButton>
            </span>
        </li>
    )
}
