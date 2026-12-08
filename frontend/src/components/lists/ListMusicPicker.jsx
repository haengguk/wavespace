import { useEffect, useRef, useState } from 'react'
import { Check, Search, X } from 'lucide-react'
import { useSearchResults } from '../../hooks/useSearchResults'
import { Button, ErrorNotice, Skeleton, SubjectArt } from '../ui'
import { itemKey, itemSub } from './listItemUtils'

const CLOSE_MS = 150
const BASE_ALBUMS = 5
const BASE_SONGS = 6
const MORE_ALBUMS = 10
const MORE_SONGS = 30

function PickRow({ entry, sub, checked, onToggle }) {
    return (
        <li>
            <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => onToggle(entry)}
                className="flex min-h-16 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-mb-surface-2"
            >
                <SubjectArt shape={entry.type === 'ARTIST' ? 'round' : 'square'} name={entry.title} photo={entry.artistImage} src={entry.imageUrl} size={48} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-mb-text">{entry.title}</span>
                    <span className="block truncate text-sm text-mb-text-2">{sub}</span>
                </span>
                <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${checked ? 'border-mb-accent bg-mb-accent text-white' : 'border-mb-input-border bg-mb-surface-2'}`}
                >
                    {checked && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
            </button>
        </li>
    )
}

function MoreButton({ onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="mx-3 mt-1 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-mb-text hover:bg-mb-surface-2"
        >
            {children}
        </button>
    )
}

const fromAlbum = (album) => ({
    type: 'ALBUM',
    itunesId: album.itunesId,
    title: album.title,
    artist: album.raw?.artistName ?? album.sub,
    imageUrl: album.cover,
})

const fromSong = (song) => ({
    type: 'SONG',
    itunesId: song.itunesId,
    title: song.title,
    artist: song.artist,
    imageUrl: song.cover,
})

// 열 때마다 새로 마운트. 고른 결과는 완료를 눌러야 반영되고 닫기는 변경 취소.
// 바깥을 눌러 여러 곡 고른 내용을 잃지 않도록 배경 클릭으로는 닫지 않음
export default function ListMusicPicker({ initial, max, onDone, onClose }) {
    const dialogRef = useRef(null)
    const inputRef = useRef(null)
    const closeTimerRef = useRef(null)
    const [closing, setClosing] = useState(false)
    const [query, setQuery] = useState('')
    const [selection, setSelection] = useState(initial)
    const [notice, setNotice] = useState('')
    const [announcement, setAnnouncement] = useState('')
    // 더 보기는 그 검색어에서만 유지
    const [expanded, setExpanded] = useState({ albums: null, songs: null })
    const trimmed = query.trim()
    const albumsOpen = expanded.albums === trimmed
    const songsOpen = expanded.songs === trimmed
    const { albums, songs, moreAlbums, moreSongs, error, stale } = useSearchResults(query, {
        albumLimit: albumsOpen ? MORE_ALBUMS : BASE_ALBUMS,
        songLimit: songsOpen ? MORE_SONGS : BASE_SONGS,
    })

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        inputRef.current?.focus()
        return () => clearTimeout(closeTimerRef.current)
    }, [])

    const close = (apply) => {
        const dialog = dialogRef.current
        if (!dialog || closeTimerRef.current) return
        if (apply) onDone(selection)
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialog.close()
            return
        }
        setClosing(true)
        closeTimerRef.current = setTimeout(() => dialog.close(), CLOSE_MS)
    }

    const selectedKeys = new Set(selection.map(itemKey))

    const toggle = (entry) => {
        const key = itemKey(entry)
        if (selectedKeys.has(key)) {
            setNotice('')
            setSelection((prev) => prev.filter((item) => itemKey(item) !== key))
            setAnnouncement(`${entry.title} 선택 해제, ${selection.length - 1}개 선택됨`)
            return
        }
        if (selection.length >= max) {
            setNotice(`리스트에는 최대 ${max}개까지 담을 수 있습니다.`)
            return
        }
        setNotice('')
        setSelection((prev) => prev.concat(entry))
        setAnnouncement(`${entry.title} 선택, ${selection.length + 1}개 선택됨`)
    }

    // iTunes 번호가 없는 내부 곡은 서버에 보낼 수 없어 제외
    const albumEntries = albums.map(fromAlbum)
    const songEntries = songs.filter((song) => song.itunesId).map(fromSong)
    const found = trimmed !== '' && !stale
    const noMatch = found && !error && albumEntries.length === 0 && songEntries.length === 0
    const loadingEmpty = trimmed !== '' && stale && albumEntries.length === 0 && songEntries.length === 0

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onCancel={(event) => {
                event.preventDefault()
                close(false)
            }}
            aria-labelledby="list-picker-title"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} w-[min(560px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40 max-md:m-0 max-md:h-full max-md:max-h-none max-md:w-full max-md:max-w-none max-md:rounded-none`}
        >
            <div className="flex h-[min(760px,calc(100dvh-48px))] flex-col max-md:h-full">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2 pt-2">
                    <button
                        type="button"
                        onClick={() => close(false)}
                        aria-label="변경 취소하고 닫기"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <h2 id="list-picker-title" className="truncate text-center text-base font-semibold">음악 담기</h2>
                    <Button size="sm" onClick={() => close(true)} className="mr-1">
                        완료
                    </Button>
                </div>

                <div className="px-4 pb-2 pt-3">
                    <div className="flex h-12 items-center gap-3 rounded-lg border border-mb-input-border bg-mb-surface-2 px-3 focus-within:border-mb-accent">
                        <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        <input
                            type="text"
                            ref={inputRef}
                            aria-label="앨범, 곡 검색"
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value)
                                setAnnouncement('')
                            }}
                            placeholder="앨범이나 곡 이름"
                            autoComplete="off"
                            spellCheck={false}
                            className="h-full min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus-visible:outline-none"
                        />
                    </div>
                    <ErrorNotice className="mt-2">{notice}</ErrorNotice>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-3" aria-busy={stale || undefined}>
                    {!trimmed && (selection.length === 0 ? (
                        <p className="px-4 py-10 text-center text-mb-text-2">리스트에 담을 앨범이나 곡 이름을 입력하세요</p>
                    ) : (
                        <section aria-labelledby="list-picker-selected">
                            <h3 id="list-picker-selected" className="px-4 pb-1 pt-2 text-lg font-semibold">
                                담은 음악 <span className="text-mb-text-2">{selection.length}/{max}</span>
                            </h3>
                            <ul>
                                {selection.map((entry) => (
                                    <PickRow key={itemKey(entry)} entry={entry} sub={itemSub(entry)} checked onToggle={toggle} />
                                ))}
                            </ul>
                        </section>
                    ))}
                    {loadingEmpty && (
                        <div className="space-y-3 px-4 py-4" aria-hidden="true">
                            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} height={48} borderRadius={4} />)}
                        </div>
                    )}
                    {noMatch && <p className="px-4 pt-4 text-mb-text-2">‘{trimmed}’와 맞는 결과가 없습니다</p>}
                    {found && error && <ErrorNotice className="px-4 pt-4">검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요.</ErrorNotice>}

                    {trimmed && albumEntries.length > 0 && (
                        <section aria-labelledby="list-picker-albums">
                            <h3 id="list-picker-albums" className="px-4 pb-1 pt-2 text-lg font-semibold">앨범</h3>
                            <ul>
                                {albumEntries.map((entry) => (
                                    <PickRow key={itemKey(entry)} entry={entry} sub={entry.artist} checked={selectedKeys.has(itemKey(entry))} onToggle={toggle} />
                                ))}
                            </ul>
                            {moreAlbums && !albumsOpen && (
                                <MoreButton onClick={() => setExpanded((prev) => ({ ...prev, albums: trimmed }))}>앨범 더 보기…</MoreButton>
                            )}
                        </section>
                    )}
                    {trimmed && songEntries.length > 0 && (
                        <section aria-labelledby="list-picker-songs">
                            <h3 id="list-picker-songs" className="px-4 pb-1 pt-4 text-lg font-semibold">곡</h3>
                            <ul>
                                {songEntries.map((entry) => (
                                    <PickRow key={itemKey(entry)} entry={entry} sub={entry.artist} checked={selectedKeys.has(itemKey(entry))} onToggle={toggle} />
                                ))}
                            </ul>
                            {moreSongs && !songsOpen && (
                                <MoreButton onClick={() => setExpanded((prev) => ({ ...prev, songs: trimmed }))}>곡 더 보기…</MoreButton>
                            )}
                        </section>
                    )}
                    <p className="sr-only" role="status">
                        {announcement || (!trimmed ? '' : stale ? '검색 중입니다' : `앨범 ${albumEntries.length}개, 곡 ${songEntries.length}개`)}
                    </p>
                </div>
            </div>
        </dialog>
    )
}
