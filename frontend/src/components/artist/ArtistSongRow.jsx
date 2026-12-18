import { Link } from 'react-router-dom'
import { MoreHorizontal, Star } from 'lucide-react'
import useMediaQuery from '../../hooks/useMediaQuery'
import { formatAverage } from '../../utils/rating'
import { releaseTitle } from '../../utils/release'
import { formatTrackTime } from '../../utils/trackTime'
import { CoverArt, RoundButton } from '../ui'
import { ROW_LINE, ROW_LINK } from '../ui/rowClass'
import SongPreviewButton from './SongPreviewButton'

// 애플 뮤직 Top Songs처럼 번호 대신 커버로 시작하는 한 줄. 줄 전체가 곡 링크이고 재생·앨범·메뉴만 그 위층
const ROW = `group ${ROW_LINE} flex min-h-[60px] items-center gap-3 py-2 md:grid md:grid-cols-[44px_minmax(0,5fr)_minmax(0,4fr)_48px_48px_44px] md:gap-x-4`

export default function ArtistSongRow({ song, preview, onMenu }) {
    const { title, album, itunesCollectionId, releaseYear, averageRating, reviewCount, durationMs } = song
    const wide = useMediaQuery('(min-width: 768px)')
    return (
        <li className={ROW}>
            <span className="relative h-11 w-11 shrink-0">
                <CoverArt src={song.imageUrl} alt="" size={44} />
                <SongPreviewButton song={song} preview={preview} variant="cover" />
            </span>
            {/* 좁은 화면은 제목 아래 앨범(줄 링크에 덮여 눌리지 않으므로 링크가 아닌 글자), md부터는 묶음을 풀어 두 칸 */}
            <div className="min-w-0 flex-1 md:contents">
                <Link to={`/songs/${song.itunesTrackId || song.id}`} className={`block truncate font-semibold text-mb-text ${ROW_LINK}`}>{title}</Link>
                <p className="truncate text-sm text-mb-text-2">
                    {album && (wide && itunesCollectionId
                        ? <Link to={`/albums/${itunesCollectionId}`} className="relative z-10 hover:text-mb-text hover:underline">{releaseTitle(album)}</Link>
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
