import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Search, Users, X } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { useSearchResults } from '../../hooks/useSearchResults'
import { addRecentSearch, readRecentSearches, removeRecentSearch } from '../../utils/recentSearches'
import { Avatar, CoverArt, ErrorNotice, Skeleton, Tabs, tabPanelProps } from '../ui'

const CLOSE_MS = 150
const LISTBOX_ID = 'palette-listbox'
const SCOPE_ID = 'palette-scope'
const optionId = (key) => `palette-option-${key}`

const allResultsPath = (query) => `/songs?q=${encodeURIComponent(query)}&type=song`
const membersPath = (query) => `/members?q=${encodeURIComponent(query)}`
const memberSub = (member) => `리뷰 ${member.reviewCount.toLocaleString()} · 팔로워 ${member.followerCount.toLocaleString()}`
const listSub = (list) => [list.owner?.username, list.ranked ? '순위' : null, `${list.itemCount.toLocaleString()}개`, `좋아요 ${list.likeCount.toLocaleString()}`]
    .filter(Boolean).join(' · ')

// 전체 탭은 묶음마다 몇 개씩, 고른 탭은 그 묶음을 더 많이. 회원·리스트는 하나 더 받아 '10+' 여부 판단.
// none·hint는 받침에 맞춘 조사까지 포함
const SHOWN_MORE = 10
const FETCH_SIZE = SHOWN_MORE + 1
const SCOPES = [
    { key: 'all', label: '전체', none: '결과가', hint: '앨범, 곡, 아티스트, 회원, 리스트 이름을', placeholder: '앨범, 곡, 아티스트, 회원, 리스트 이름', limits: { album: 5, song: 6, artist: 3, person: 3, list: 3 } },
    { key: 'music', label: '음악', none: '음악이', hint: '앨범, 곡, 아티스트 이름을', placeholder: '앨범, 곡, 아티스트 이름', limits: { album: 10, song: 12, artist: 3 } },
    { key: 'people', label: '회원', none: '회원이', hint: '회원 아이디를', placeholder: '회원 아이디', limits: { person: SHOWN_MORE }, failed: '회원을' },
    { key: 'lists', label: '리스트', none: '리스트가', hint: '리스트 제목을', placeholder: '리스트 제목', limits: { list: SHOWN_MORE }, failed: '리스트를' },
]

const GROUPS = [
    { id: 'palette-albums', title: '앨범', kind: 'album', unit: '개' },
    { id: 'palette-songs', title: '곡', kind: 'song', unit: '개' },
    { id: 'palette-artists', title: '아티스트', kind: 'artist', unit: '명' },
    { id: 'palette-people', title: '회원', kind: 'person', unit: '명' },
    { id: 'palette-lists', title: '리스트', kind: 'list', unit: '개' },
]

const countLabel = (items) => (items.length > SHOWN_MORE ? `${SHOWN_MORE}+` : String(items.length))

// 리스트 카드의 커버 줄을 40px 안 2×2로 줄인 표지. 앨범 표지와 한눈에 구별됨
function ListThumb({ covers = [] }) {
    return (
        <span className="grid h-10 w-10 shrink-0 grid-cols-2 gap-px overflow-hidden rounded bg-mb-surface" aria-hidden="true">
            {Array.from({ length: 4 }, (_, index) => (
                covers[index]
                    ? <img key={index} src={covers[index]} alt="" loading="lazy" className="h-full w-full bg-mb-surface-2 object-cover" />
                    : <span key={index} className="bg-mb-bg" />
            ))}
        </span>
    )
}

function OptionRow({ option, active, busy, onSelect, onHover, rowRef }) {
    return (
        <div
            ref={rowRef}
            id={optionId(option.key)}
            role="option"
            aria-selected={active}
            aria-busy={busy || undefined}
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={onHover}
            onClick={onSelect}
            className={`relative z-10 flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 ${busy ? 'opacity-60' : ''}`}
        >
            {option.lead}
            <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-mb-text">{option.label}</span>
                {option.sub && <span className="block truncate text-sm text-mb-text-2">{option.sub}</span>}
            </span>
        </div>
    )
}

function Group({ id, title, children }) {
    return (
        <div role="group" aria-labelledby={id}>
            <p id={id} className="px-4 pb-1 pt-3 text-sm font-semibold text-mb-text-2">{title}</p>
            {children}
        </div>
    )
}

// 열 때마다 새로 마운트해 입력값과 활성 행, 탭을 처음 상태로 시작한다.
export default function CommandPalette({ onClose }) {
    const navigate = useNavigate()
    const { user } = useAuth()
    const dialogRef = useRef(null)
    const inputRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const closeTimerRef = useRef(null)
    useEffect(() => () => clearTimeout(closeTimerRef.current), [])
    const listRef = useRef(null)
    const indicatorRef = useRef(null)
    const rowRefs = useRef(new Map())
    const lastSignature = useRef('')
    const [query, setQuery] = useState('')
    const [scopeKey, setScopeKey] = useState('all')
    const [closing, setClosing] = useState(false)
    const [recents, setRecents] = useState(readRecentSearches)
    const [activeKey, setActiveKey] = useState(null)
    const trimmed = query.trim()
    const scope = SCOPES.find((item) => item.key === scopeKey)
    // 탭을 바꿔도 다시 요청하지 않도록 가장 많이 보여 주는 탭 기준으로 한 번에 받음
    const { albums, songs, artists, people, lists, error, peopleError, listsError, stale } = useSearchResults(query, {
        albumLimit: SCOPES[1].limits.album,
        songLimit: SCOPES[1].limits.song,
        people: FETCH_SIZE,
        lists: FETCH_SIZE,
    })

    const options = useMemo(() => {
        if (!trimmed) {
            return recents.map((term) => ({
                key: `r-${term}`,
                kind: 'recent',
                term,
                label: term,
                lead: <Clock className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />,
            }))
        }
        const limit = (kind) => scope.limits[kind] ?? 0
        const music = scope.key === 'all' || scope.key === 'music'
        return [
            ...albums.slice(0, limit('album')).map((album) => ({
                key: album.key,
                kind: 'album',
                to: album.to,
                label: album.title,
                sub: album.sub,
                lead: <CoverArt src={album.cover} alt="" size={40} />,
            })),
            ...songs.slice(0, limit('song')).map((song) => ({
                key: song.key,
                kind: 'song',
                to: song.to,
                state: song.state,
                label: song.title,
                sub: song.artist,
                lead: <CoverArt src={song.cover} alt="" size={40} />,
            })),
            ...artists.slice(0, limit('artist')).map((name) => ({
                key: `a-${name}`,
                kind: 'artist',
                to: `/artists/${encodeURIComponent(name)}`,
                label: name,
                lead: <Avatar name={name} size={40} />,
            })),
            ...people.slice(0, limit('person')).map((member) => ({
                key: `u-${member.id}`,
                kind: 'person',
                to: user?.username === member.username ? '/profile' : `/users/${member.id}`,
                label: member.username,
                sub: memberSub(member),
                lead: <Avatar name={member.username} path={member.avatarPath} size={40} />,
            })),
            ...lists.slice(0, limit('list')).map((list) => ({
                key: `l-${list.id}`,
                kind: 'list',
                to: `/lists/${list.id}`,
                label: list.title,
                sub: listSub(list),
                lead: <ListThumb covers={list.previewImages} />,
            })),
            // 음악 전체 결과와 섞이지 않도록 회원 전체는 따로 한 행
            ...(limit('person') > 0 && people.length > 0 ? [{
                key: 'members',
                kind: 'members',
                to: membersPath(trimmed),
                label: `‘${trimmed}’ 회원 모두 보기`,
                lead: <Users className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />,
            }] : []),
            ...(music ? [{
                key: 'all',
                kind: 'all',
                label: `‘${trimmed}’ 음악 검색 결과 보기`,
                lead: <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />,
            }] : []),
        ]
    }, [trimmed, recents, albums, songs, artists, people, lists, user, scope])

    const found = trimmed !== '' && !stale
    const activeIndex = Math.max(0, options.findIndex((option) => option.key === activeKey))
    const active = options[activeIndex]

    // 검색 중에는 이전 검색어의 숫자를 보이지 않게 숨기되 자리는 남겨, 가운데 정렬된 탭 이름이 흔들리지 않음
    const scopeItems = useMemo(() => SCOPES.map((item) => {
        const items = item.key === 'people' ? people : item.key === 'lists' ? lists : null
        const failed = item.key === 'people' ? peopleError : listsError
        if (!items || !trimmed || error || failed) return { key: item.key, label: item.label }
        return {
            key: item.key,
            label: (
                <>
                    {item.label}{' '}
                    <span className={`text-sm font-normal text-mb-text-2 ${found ? '' : 'invisible'}`}>{countLabel(items)}</span>
                </>
            ),
        }
    }), [people, lists, trimmed, found, error, peopleError, listsError])
    // 회원·리스트 검색만 실패하면 그 탭에서만 오류로 알림. 전체 탭은 남은 묶음을 그대로 보임
    const scopeFailed = (scope.key === 'people' && peopleError) || (scope.key === 'lists' && listsError)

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

    const mountDialog = (node) => {
        dialogRef.current = node
        if (node && !node.open) node.showModal()
    }

    // 활성 행 배경 하나가 행 사이를 옮겨 다닌다. 목록이 바뀐 순간에는 전환 없이 자리만 잡는다.
    useLayoutEffect(() => {
        const indicator = indicatorRef.current
        const row = active ? rowRefs.current.get(active.key) : null
        if (!indicator) return
        if (!row) {
            indicator.style.opacity = '0'
            return
        }
        const signature = options.map((option) => option.key).join('|')
        const jump = signature !== lastSignature.current
        lastSignature.current = signature
        if (jump) indicator.style.transition = 'none'
        indicator.style.opacity = '1'
        indicator.style.height = `${row.offsetHeight}px`
        indicator.style.transform = `translateY(${row.offsetTop}px)`
        if (jump) {
            void indicator.offsetHeight
            indicator.style.transition = ''
        }
        row.scrollIntoView({ block: 'nearest' })
    }, [active, options])

    const go = (option) => {
        if (!option) return
        if (option.kind === 'recent') {
            // 회원·리스트 탭에서는 음악 결과 화면 대신 그 탭에서 다시 찾음
            if (scope.key === 'people' || scope.key === 'lists') {
                setQuery(option.term)
                return
            }
            setRecents(addRecentSearch(option.term))
            navigate(allResultsPath(option.term))
        } else if (option.kind === 'all') {
            addRecentSearch(trimmed)
            navigate(allResultsPath(trimmed))
        } else {
            addRecentSearch(trimmed)
            navigate(option.to, option.state ? { state: option.state } : undefined)
        }
        requestClose()
    }

    // 입력이 결과보다 앞서 있으면 낡은 행 대신 그 탭의 전체 결과로. 리스트는 모아 보는 화면이 없어 기다림
    const staleTarget = () => {
        if (scope.key === 'lists') return null
        if (scope.key === 'people') return { kind: 'members', to: membersPath(trimmed) }
        return options.find((option) => option.kind === 'all')
    }

    const move = (step) => {
        if (options.length === 0) return
        setActiveKey(options[(activeIndex + step + options.length) % options.length].key)
    }

    const changeScope = (key) => {
        setScopeKey(key)
        setActiveKey(null)
        // 마우스로 탭을 고르면 바로 이어 입력하도록 입력칸으로. 방향키 이동은 Tabs가 탭에 초점을 둠
        inputRef.current?.focus()
    }

    const handleKeyDown = (event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'ArrowDown') {
            event.preventDefault()
            move(1)
        } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            move(-1)
        } else if (event.key === 'Enter') {
            event.preventDefault()
            go(trimmed && stale ? staleTarget() : active)
        } else if (event.key === 'Delete' && !trimmed && active) {
            event.preventDefault()
            setRecents(removeRecentSearch(active.term))
        }
    }

    const resultCount = options.filter((option) => GROUPS.some((group) => group.kind === option.kind)).length
    const anyResult = trimmed !== '' && resultCount > 0
    const loadingEmpty = trimmed !== '' && stale && !anyResult
    const noMatch = found && !error && !scopeFailed && !anyResult
    const footerOptions = options.filter((option) => option.kind === 'members' || option.kind === 'all')
    const counts = GROUPS
        .map((group) => [group, options.filter((option) => option.kind === group.kind).length])
        .filter(([, count]) => count > 0)
        .map(([group, count]) => `${group.title} ${count}${group.unit}`)
        .join(', ')
    const status = !trimmed
        ? ''
        : stale ? '검색 중입니다'
            : error || scopeFailed ? '검색하지 못했습니다'
                : noMatch ? `‘${trimmed}’에 맞는 ${scope.none} 없습니다`
                    : `${scope.label} 탭: ${counts}`

    return (
        <dialog
            ref={mountDialog}
            onClose={onClose}
            onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
            onClick={(event) => {
                if (event.target === dialogRef.current && pressedBackdrop.current) requestClose()
            }}
            onCancel={(event) => {
                event.preventDefault()
                requestClose()
            }}
            aria-label="검색"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} mb-auto mt-[15vh] max-h-[calc(100dvh-15vh-16px)] w-[min(640px,calc(100%-32px))] overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40 max-md:m-0 max-md:h-full max-md:max-h-none max-md:w-full max-md:max-w-none max-md:rounded-none`}
        >
            <div className="flex max-h-[inherit] flex-col max-md:h-full max-md:pb-[env(safe-area-inset-bottom)] max-md:pt-[env(safe-area-inset-top)]">
                <div className="flex items-center gap-2 pl-4 pr-2">
                    <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={LISTBOX_ID}
                        aria-autocomplete="list"
                        aria-activedescendant={active ? optionId(active.key) : undefined}
                        aria-label={`${scope.placeholder} 검색`}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={scope.placeholder}
                        autoComplete="off"
                        spellCheck={false}
                        className="h-14 min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus-visible:outline-none"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => {
                                setQuery('')
                                inputRef.current?.focus()
                            }}
                            aria-label="입력 지우기"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                        >
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text-2">
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={requestClose}
                        aria-label="검색 닫기"
                        className="flex h-11 shrink-0 items-center justify-center rounded-lg px-2 text-body font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text md:w-11 md:px-0"
                    >
                        <span className="md:hidden">취소</span>
                        <X className="hidden h-5 w-5 md:block" aria-hidden="true" />
                    </button>
                </div>
                <Tabs label="검색 범위" idBase={SCOPE_ID} value={scope.key} onChange={changeScope} items={scopeItems} fill className="shrink-0" />

                <div {...tabPanelProps(SCOPE_ID, scope.key)} className="min-h-0 flex-1 overflow-y-auto md:max-h-[420px]">
                    {!trimmed && recents.length === 0 && (
                        <p className="px-4 py-8 text-center text-mb-text-2">{scope.hint} 입력하세요</p>
                    )}
                    {loadingEmpty && (
                        <div className="space-y-3 px-4 py-4" aria-hidden="true">
                            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={40} borderRadius={4} />)}
                        </div>
                    )}
                    {noMatch && (
                        <p className="px-4 py-4 text-mb-text-2">‘{trimmed}’에 맞는 {scope.none} 없습니다</p>
                    )}
                    {found && error && <ErrorNotice className="px-4 pt-4">검색하지 못했습니다. 잠시 뒤 다시 시도해 주세요.</ErrorNotice>}
                    {found && !error && scopeFailed && (
                        <ErrorNotice className="px-4 py-4">{scope.failed} 찾지 못했습니다. 검색어를 다시 입력해 보세요.</ErrorNotice>
                    )}

                    <div
                        id={LISTBOX_ID}
                        ref={listRef}
                        role="listbox"
                        aria-label={trimmed ? `${scope.label} 검색 결과` : '최근 검색'}
                        aria-busy={stale || undefined}
                        className={`relative pb-2 ${options.length === 0 ? 'hidden' : ''}`}
                    >
                        <div
                            ref={indicatorRef}
                            aria-hidden="true"
                            className="mb-cmd-active pointer-events-none absolute inset-x-0 top-0 bg-mb-accent-soft opacity-0"
                        />
                        {!trimmed && options.length > 0 && (
                            <Group id="palette-recent" title="최근 검색">
                                {options.map((option) => (
                                    <div key={option.key} className="flex items-center">
                                        <div className="min-w-0 flex-1">
                                            <OptionRow
                                                option={option}
                                                active={option.key === active?.key}
                                                onSelect={() => go(option)}
                                                onHover={() => setActiveKey(option.key)}
                                                rowRef={(node) => { if (node) rowRefs.current.set(option.key, node); else rowRefs.current.delete(option.key) }}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setRecents(removeRecentSearch(option.term))}
                                            aria-label={`최근 검색 ${option.term} 지우기`}
                                            className="relative z-10 mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                                        >
                                            <X className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                    </div>
                                ))}
                            </Group>
                        )}
                        {trimmed && (
                            <>
                                {GROUPS.map((group) => {
                                    const rows = options.filter((option) => option.kind === group.kind)
                                    if (rows.length === 0) return null
                                    return (
                                        <Group key={group.id} id={group.id} title={group.title}>
                                            {rows.map((option) => (
                                                <OptionRow
                                                    key={option.key}
                                                    option={option}
                                                    busy={stale}
                                                    active={option.key === active?.key}
                                                    onSelect={() => go(option)}
                                                    onHover={() => setActiveKey(option.key)}
                                                    rowRef={(node) => { if (node) rowRefs.current.set(option.key, node); else rowRefs.current.delete(option.key) }}
                                                />
                                            ))}
                                        </Group>
                                    )
                                })}
                                {footerOptions.length > 0 && (
                                    <div className={anyResult ? 'mt-2 border-t border-mb-border pt-2' : ''}>
                                        {footerOptions.map((option) => (
                                            <OptionRow
                                                key={option.key}
                                                option={option}
                                                busy={option.kind === 'members' && stale}
                                                active={option.key === active?.key}
                                                onSelect={() => go(option)}
                                                onHover={() => setActiveKey(option.key)}
                                                rowRef={(node) => { if (node) rowRefs.current.set(option.key, node); else rowRefs.current.delete(option.key) }}
                                            />
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>

                <p className="hidden shrink-0 gap-4 border-t border-mb-border px-4 py-2 text-sm text-mb-text-2 md:flex" aria-hidden="true">
                    <span><kbd className="mb-kbd">↑</kbd> <kbd className="mb-kbd">↓</kbd> 이동</span>
                    <span><kbd className="mb-kbd">Enter</kbd> 열기</span>
                    <span><kbd className="mb-kbd">Esc</kbd> 닫기</span>
                </p>
                <div className="sr-only" role="status" aria-live="polite">{status}</div>
            </div>
        </dialog>
    )
}
