import { useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useSearchResults } from '../../hooks/useSearchResults'
import { withAndParticle } from '../../utils/korean'
import { searchFailureText } from '../../utils/searchResults'
import { CoverArt, DialogShell, ErrorNotice, Skeleton } from '../ui'
import { SOFT_GROUP_FOCUS_CLASS } from '../ui/fieldClass'

function ResultRow({ item, taken, takenLabel, pickLabel, onPick }) {
    return (
        <li>
            <button
                type="button"
                disabled={taken}
                onClick={() => onPick(item)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-mb-surface-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
            >
                <CoverArt src={item.cover} alt="" size={40} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-mb-text">{item.title}</span>
                    <span className="block truncate text-sm text-mb-text-2">{item.sub}</span>
                </span>
                {taken && <span className="shrink-0 text-sm text-mb-text-2">{takenLabel}</span>}
                {!taken && pickLabel && <span className="shrink-0 text-sm font-semibold text-mb-accent-text">{pickLabel}</span>}
            </button>
        </li>
    )
}

const ALL_TYPES = ['ALBUM', 'SONG']

// 열 때마다 새로 마운트. takenKeys는 이미 담긴 "SONG:번호" 형태의 키.
// pickLabel을 주면 고른 뒤에도 닫지 않고 이어서 고를 수 있는 목록으로 쓰며, notice는 그때 보일 오류 문구.
// types로 고를 수 있는 종류 제한. 곡만 받는 글 첨부 등에 사용
export default function PickDialog({
    title,
    hint = '곡이나 앨범 이름을 입력하세요',
    placeholder = '곡이나 앨범 이름',
    types = ALL_TYPES,
    takenKeys,
    takenLabel = '이미 고름',
    pickLabel,
    notice,
    onPick,
    onClose,
}) {
    const dialogRef = useRef(null)
    const inputRef = useRef(null)
    const [query, setQuery] = useState('')
    const trimmed = query.trim()
    const withAlbums = types.includes('ALBUM')
    const { albums, songs, loading, error, songsError, albumsError, stale } = useSearchResults(query, withAlbums ? {} : { albumLimit: 0 })

    // iTunes 번호가 없는 내부 곡은 서버에 보낼 수 없어 제외
    const albumItems = albums.map((album) => ({ ...album, type: 'ALBUM' }))
    const songItems = types.includes('SONG')
        ? songs.filter((song) => song.itunesId).map((song) => ({ ...song, sub: song.artist, type: 'SONG' }))
        : []
    const searchLabel = types.length === 1 && types[0] === 'SONG' ? '곡 검색' : '곡, 앨범 검색'
    const found = trimmed !== '' && !stale
    const failure = searchFailureText({ songs: songItems, songsError, albumsError })
    const noMatch = found && !loading.albums && !error && !failure && albumItems.length === 0 && songItems.length === 0
    const loadingEmpty = trimmed !== '' && (stale || loading.albums) && albumItems.length === 0 && songItems.length === 0

    const groups = [
        { title: '곡', items: songItems },
        { title: '앨범', items: albumItems },
    ].filter((group) => group.items.length > 0)

    return (
        <DialogShell
            ref={dialogRef}
            variant="fullscreen"
            sizeClass="w-[min(520px,calc(100%-32px))]"
            initialFocusRef={inputRef}
            onClose={onClose}
            aria-labelledby="pick-dialog-title"
        >
            <div className="flex max-h-[min(620px,calc(100dvh-48px))] flex-col max-md:h-full max-md:max-h-none">
                <div className="flex items-center justify-between gap-2 pl-5 pr-2 pt-3">
                    <h2 id="pick-dialog-title" className="min-w-0 truncate text-xl font-semibold">{title}</h2>
                    <button
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        aria-label="닫기"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                {/* 공용 입력 모양: 회색 면 하나에 검색 아이콘과 입력칸, 포커스는 면의 진한 고리 */}
                <div className="border-b border-mb-border px-4 pb-3 pt-2">
                    <label className={`flex h-11 cursor-text items-center gap-2.5 rounded-[12px] bg-mb-surface-2 px-3.5 ${SOFT_GROUP_FOCUS_CLASS}`}>
                        <Search className="h-[18px] w-[18px] shrink-0 text-mb-text-2" aria-hidden="true" />
                        <input
                            type="text"
                            ref={inputRef}
                            aria-label={searchLabel}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={placeholder}
                            autoComplete="off"
                            spellCheck={false}
                            className="h-full min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus:outline-none"
                        />
                    </label>
                </div>

                <div className="min-h-[200px] flex-1 overflow-y-auto pb-[calc(0.5rem+env(safe-area-inset-bottom))]" aria-busy={stale || undefined}>
                    {notice && <ErrorNotice className="px-5 pt-3">{notice}</ErrorNotice>}
                    {!trimmed && <p className="px-5 py-8 text-center text-mb-text-2">{hint}</p>}
                    {loadingEmpty && (
                        <div className="space-y-3 px-4 py-4" aria-hidden="true">
                            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={40} borderRadius={4} />)}
                        </div>
                    )}
                    {noMatch && <p className="px-5 pt-4 text-mb-text-2">{withAndParticle(`‘${trimmed}’`)} 맞는 결과가 없습니다.</p>}
                    {found && (error || failure) && <ErrorNotice className="px-5 pt-4">{error ? '검색하지 못했습니다.' : failure} 잠시 후 다시 시도해 주세요.</ErrorNotice>}
                    <p className="sr-only" role="status">
                        {!trimmed ? ''
                            : stale || loading.albums ? '검색 중입니다'
                                : error ? '검색하지 못했습니다'
                                    : withAlbums ? `곡 ${songItems.length}개, 앨범 ${albumItems.length}개` : `곡 ${songItems.length}개`}
                    </p>
                    {trimmed !== '' && groups.map((group) => (
                        <section key={group.title}>
                            <h3 className="px-5 pb-1 pt-3 text-sm font-semibold text-mb-text-2">{group.title}</h3>
                            <ul>
                                {group.items.map((item) => (
                                    <ResultRow key={item.key} item={item} taken={takenKeys.has(`${item.type}:${item.itunesId}`)} takenLabel={takenLabel} pickLabel={pickLabel} onPick={onPick} />
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            </div>
        </DialogShell>
    )
}
