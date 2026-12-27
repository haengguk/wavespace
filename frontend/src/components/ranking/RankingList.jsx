import { Link } from 'react-router-dom'
import useNearViewport from '../../hooks/useNearViewport'
import useSongListPreviews, { PREVIEW_CHUNK } from '../../hooks/useSongListPreviews'
import { coverAt } from '../../utils/coverUrl'
import { genreLabel } from '../../utils/genreLabel'
import { formatAverage } from '../../utils/rating'
import { releaseTitle } from '../../utils/release'
import { previewTargetOf } from '../../utils/reviewPreview'
import { artistSubjectPath } from '../../utils/reviewSubject'
import PreviewButton from '../review/PreviewButton'
import { ArtistLink, PlayButton, PreviewCredit, Skeleton, SubjectArt } from '../ui'
import { ROW_LINE, ROW_LINK } from '../ui/rowClass'
import StarIcon from '../ui/StarIcon'

const TOP_RANKS = 3
const NO_SONGS = []
// 앨범·아티스트는 하나씩 iTunes에 물어야 해서, 터치 기기의 미리 조회는 앞쪽 순위까지만
const EAGER_RANKS = 20
// 뒤 묶음의 첫 곡이 화면에 들어오기 전에 조회를 마치도록 열 줄 앞에서 시작
const REST_TRIGGER = PREVIEW_CHUNK - 10

const ROW_PATHS = {
    ALBUM: (item) => `/albums/${item.itunesId}`,
    SONG: (item) => `/songs/${item.itunesId}`,
    ARTIST: (item) => artistSubjectPath(item.title, item.itunesId),
}

// 휴대폰은 순위 | 커버 | 제목·평점 | 재생, sm부터 평점이 오른쪽 칸으로. md부터는 제목과 평점 사이에 대상마다 다른 열.
// 줄마다 따로인 격자라 세로선이 맞도록 평점 칸까지 폭을 고정
const ROW_GRID = 'grid grid-cols-[2rem_4rem_minmax(0,1fr)_2.75rem] items-center gap-x-3 sm:grid-cols-[2rem_4rem_minmax(0,1fr)_auto_2.75rem] sm:gap-x-4'
const FULL_HEIGHT = 'row-span-2 sm:row-span-1'
const COLUMN_GRID = {
    SONG: 'md:grid-cols-[2rem_4rem_minmax(0,5fr)_minmax(0,4fr)_6.5rem_5rem_2.75rem] lg:gap-x-6 lg:grid-cols-[2rem_4rem_minmax(0,5fr)_minmax(0,4fr)_minmax(0,2fr)_5rem_2.75rem]',
    ALBUM: 'md:grid-cols-[2rem_4rem_minmax(0,5fr)_minmax(0,3fr)_4rem_5rem_2.75rem] lg:gap-x-6',
    ARTIST: 'md:grid-cols-[2rem_4rem_minmax(0,5fr)_minmax(0,3fr)_5rem_2.75rem] lg:gap-x-6',
}

const targetOf = (item) => previewTargetOf(item.type === 'ARTIST'
    ? { targetType: 'ARTIST', artistName: item.title, itunesArtistId: item.itunesId }
    : item.type === 'ALBUM'
        ? { targetType: 'ALBUM', itunesCollectionId: item.itunesId }
        : { songItunesTrackId: item.itunesId })

// 곡은 순위 순서대로 이어 듣고, 앨범은 첫 수록곡, 아티스트는 대표곡 하나. 들을 수 없으면 자리만 비움
function RankingPlay({ item, preview, missing }) {
    if (missing) return null
    if (preview) {
        return (
            <PlayButton
                variant="round"
                playing={preview.playing}
                loaded={preview.loaded}
                onClick={preview.toggle}
                aria-label={preview.playing ? `${item.title} 미리듣기 일시정지` : `${item.title} 미리듣기`}
                className="z-10"
            />
        )
    }
    return (
        <PreviewButton
            target={targetOf(item)}
            title={item.title}
            variant="round"
            eager={item.type !== 'SONG' && item.rank <= EAGER_RANKS}
            className="z-10 [&[aria-disabled=true]:not(:focus)]:invisible"
        />
    )
}

function Column({ label, children }) {
    return (
        <span className="mb-hit-box hidden min-w-0 truncate text-sm tabular-nums text-mb-text-2 md:block">
            {children && <><span className="sr-only">{label} </span>{children}</>}
        </span>
    )
}

// 값이 없어도 칸은 비워 두어 세로선을 맞춤
function Columns({ item }) {
    if (item.type === 'SONG') {
        return (
            <>
                <Column label="앨범">
                    {item.album && (item.itunesCollectionId
                        ? <Link to={`/albums/${item.itunesCollectionId}`} className="mb-hit z-10 rounded hover:text-mb-text hover:underline">{releaseTitle(item.album)}</Link>
                        : releaseTitle(item.album))}
                </Column>
                <Column label="장르">{genreLabel(item.genre)}</Column>
            </>
        )
    }
    return (
        <>
            <Column label="장르">{genreLabel(item.genre)}</Column>
            {item.type === 'ALBUM' && <Column label="발매 연도">{item.releaseYear}</Column>}
        </>
    )
}

// 아티스트는 커버 대신 위키미디어 사진(없으면 기본 모노그램 원)과 이름만. 1~3위는 커버·순위 숫자로 에디토리얼 위계 강조
function RankingRow({ item, preview, missing }) {
    const isArtist = item.type === 'ARTIST'
    const top = item.rank <= TOP_RANKS
    return (
        // 제목 링크가 줄 전체를 덮고 아티스트 링크와 재생 단추만 그 위로 올림. 순위 숫자는 화면 제목과 같은 왼쪽 선에서 시작
        <li className={`${ROW_LINE} ${ROW_GRID} ${COLUMN_GRID[item.type] ?? COLUMN_GRID.SONG} ${top ? 'py-3' : 'py-2.5'}`}>
            <span className={`${FULL_HEIGHT} tabular-nums ${top ? 'text-headline-sm font-bold text-mb-text' : 'font-semibold text-mb-text-2'}`}>
                {item.rank}
                <span className="sr-only">위</span>
            </span>
            {/* 1~3위만 커버가 커도 제목은 모두 같은 세로선에서 시작 */}
            <span className={FULL_HEIGHT}>
                <SubjectArt
                    shape={isArtist ? 'round' : 'square'}
                    name={item.title}
                    src={coverAt(item.imageUrl, 200)}
                    photo={item.artistImage}
                    size={top ? 64 : 52}
                />
            </span>
            <span className="col-start-3 row-start-1 min-w-0 self-end sm:self-center">
                <Link
                    to={(ROW_PATHS[item.type] ?? ROW_PATHS.SONG)(item)}
                    className={`line-clamp-2 break-words font-semibold leading-snug text-mb-text lg:line-clamp-1 ${ROW_LINK} ${top ? 'text-lead' : ''}`}
                >
                    {item.title}
                </Link>
                {!isArtist && (
                    // 긴 이름만 줄이고 연도는 항상 온전히. 앨범은 md부터 연도 열이 따로 있어 여기서는 뺌
                    <span className="flex text-sm text-mb-text-2">
                        <span className="mb-hit-line min-w-0 truncate"><ArtistLink name={item.artist} /></span>
                        {item.releaseYear && (
                            <span className={`shrink-0 whitespace-pre ${item.type === 'ALBUM' ? 'md:hidden' : ''}`}>
                                {item.artist ? ' · ' : ''}{item.releaseYear}
                            </span>
                        )}
                    </span>
                )}
            </span>
            <Columns item={item} />
            <span className="col-start-3 row-start-2 flex items-center gap-2 self-start pt-0.5 text-sm tabular-nums sm:col-start-4 sm:row-start-1 sm:block sm:self-center sm:pt-0 sm:text-right md:col-auto md:row-auto">
                <span className="flex items-center gap-1 font-semibold text-mb-text sm:justify-end sm:text-base">
                    <StarIcon fill={1} className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span className="sr-only">평균</span>
                    {formatAverage(item.averageRating)}
                </span>
                <span className="text-mb-text-2">평가 {item.ratingCount.toLocaleString()}</span>
            </span>
            <span className={`${FULL_HEIGHT} col-start-4 row-start-1 flex h-11 sm:col-start-5 md:col-auto md:row-auto`}>
                <RankingPlay item={item} preview={preview} missing={missing} />
            </span>
        </li>
    )
}

export default function RankingList({ items, className = '' }) {
    const [restRef, nearRest] = useNearViewport()
    const songs = items[0]?.type === 'SONG' ? items : NO_SONGS
    const previewAt = useSongListPreviews(songs, nearRest)

    return (
        <div className={`relative ${className}`}>
            {/* 뒤 묶음이 놓인 구간 전체를 덮는 표식. 한 줄에만 걸면 목록 끝으로 건너뛸 때 놓침 */}
            {songs.length > PREVIEW_CHUNK && (
                <span ref={restRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0" style={{ top: `${(REST_TRIGGER / songs.length) * 100}%` }} />
            )}
            <ol>
                {items.map((item, index) => (
                    <RankingRow
                        key={`${item.type}-${item.itunesId}`}
                        item={item}
                        {...(item.type === 'SONG' ? previewAt(index) : {})}
                    />
                ))}
            </ol>
            <PreviewCredit className="mt-3 block text-right" />
        </div>
    )
}

export function RankingListSkeleton() {
    return (
        <div aria-hidden="true" className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: 8 }, (_, index) => {
                const size = index < TOP_RANKS ? 64 : 52
                return (
                    <div key={index} className={`flex items-center gap-3 sm:gap-4 ${index < TOP_RANKS ? 'py-3' : 'py-2.5'}`}>
                        <Skeleton containerClassName="w-8 shrink-0" width={18} height={20} />
                        <Skeleton containerClassName="w-16 shrink-0 leading-none" width={size} height={size} borderRadius={6} />
                        <div className="min-w-0 flex-1">
                            <Skeleton height={18} width="55%" />
                            <Skeleton height={14} width="35%" />
                        </div>
                        <div className="hidden min-w-0 flex-1 md:block">
                            <Skeleton height={14} width="40%" />
                        </div>
                        <Skeleton circle containerClassName="shrink-0 leading-none" width={44} height={44} />
                    </div>
                )
            })}
        </div>
    )
}
