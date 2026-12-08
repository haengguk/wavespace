import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useSearchResults } from '../../hooks/useSearchResults'
import { CoverArt, ErrorNotice, Skeleton } from '../ui'

const CLOSE_MS = 150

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
    hint = '앨범이나 곡 이름을 입력하세요',
    placeholder = '앨범이나 곡 이름',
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
    const closeTimerRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const [closing, setClosing] = useState(false)
    const [query, setQuery] = useState('')
    const trimmed = query.trim()
    const { albums, songs, error, stale } = useSearchResults(query)

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        inputRef.current?.focus()
        return () => clearTimeout(closeTimerRef.current)
    }, [])

    const requestClose = () => {
        const dialog = dialogRef.current
        if (!dialog || closeTimerRef.current) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialog.close()
            return
        }
        setClosing(true)
        closeTimerRef.current = setTimeout(() => dialog.close(), CLOSE_MS)
    }

    // iTunes 번호가 없는 내부 곡은 서버에 보낼 수 없어 제외
    const albumItems = types.includes('ALBUM') ? albums.map((album) => ({ ...album, type: 'ALBUM' })) : []
    const songItems = types.includes('SONG')
        ? songs.filter((song) => song.itunesId).map((song) => ({ ...song, sub: song.artist, type: 'SONG' }))
        : []
    const searchLabel = types.length === 1 && types[0] === 'SONG' ? '곡 검색' : '앨범, 곡 검색'
    const found = trimmed !== '' && !stale
    const noMatch = found && !error && albumItems.length === 0 && songItems.length === 0
    const loadingEmpty = trimmed !== '' && stale && albumItems.length === 0 && songItems.length === 0

    const groups = [
        { title: '앨범', items: albumItems },
        { title: '곡', items: songItems },
    ].filter((group) => group.items.length > 0)

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
            onClick={(event) => {
                if (event.target === dialogRef.current && pressedBackdrop.current) requestClose()
            }}
            onCancel={(event) => {
                event.preventDefault()
                requestClose()
            }}
            aria-labelledby="pick-dialog-title"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} w-[min(520px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40 max-md:m-0 max-md:h-full max-md:max-h-none max-md:w-full max-md:max-w-none max-md:rounded-none`}
        >
            <div className="flex max-h-[min(620px,calc(100dvh-48px))] flex-col max-md:h-full max-md:max-h-none">
                <div className="flex items-center justify-between gap-2 pl-5 pr-2 pt-3">
                    <h2 id="pick-dialog-title" className="min-w-0 truncate text-xl font-semibold">{title}</h2>
                    <button
                        type="button"
                        onClick={requestClose}
                        aria-label="닫기"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                <div className="flex items-center gap-3 border-b border-mb-border pl-5 pr-2">
                    <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                    <input
                        type="text"
                        ref={inputRef}
                        aria-label={searchLabel}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={placeholder}
                        autoComplete="off"
                        spellCheck={false}
                        className="h-12 min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus-visible:outline-none"
                    />
                </div>

                <div className="min-h-[200px] flex-1 overflow-y-auto pb-2" aria-busy={stale || undefined}>
                    {notice && <ErrorNotice className="px-5 pt-3">{notice}</ErrorNotice>}
                    {!trimmed && <p className="px-5 py-8 text-center text-mb-text-2">{hint}</p>}
                    {loadingEmpty && (
                        <div className="space-y-3 px-4 py-4" aria-hidden="true">
                            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={40} borderRadius={4} />)}
                        </div>
                    )}
                    {noMatch && <p className="px-5 pt-4 text-mb-text-2">‘{trimmed}’와 맞는 결과가 없습니다</p>}
                    {found && error && <ErrorNotice className="px-5 pt-4">검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요.</ErrorNotice>}
                    <p className="sr-only" role="status">
                        {!trimmed ? '' : stale ? '검색 중입니다' : types.includes('ALBUM') ? `앨범 ${albumItems.length}개, 곡 ${songItems.length}개` : `곡 ${songItems.length}개`}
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
        </dialog>
    )
}
