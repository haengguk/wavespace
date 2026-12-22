import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Disc3, Search, Users, X } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { useArtistPhotos } from '../../hooks/useArtistPhotos'
import useFeaturedSongs from '../../hooks/useFeaturedSongs'
import { useSearchResults } from '../../hooks/useSearchResults'
import { addRecentSearch, readRecentSearches, removeRecentSearch } from '../../utils/recentSearches'
import { releaseTitle } from '../../utils/release'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { artistIdsByName, searchFailureText, splitArtists } from '../../utils/searchResults'
import { titleKey } from '../../utils/songIdentity'
import { Avatar, Button, CoverArt, DialogShell, ErrorNotice, Skeleton, SubjectArt, Tabs, tabPanelProps } from '../ui'
import PaletteCloseButton from './PaletteCloseButton'
import {
    PALETTE_ALL_PLACEHOLDER,
    PALETTE_BODY_CLASS,
    PALETTE_DIALOG,
    PALETTE_INPUT_CLASS,
    PALETTE_INPUT_ROW_CLASS,
} from './paletteShell'

const LISTBOX_ID = 'palette-listbox'
const SCOPE_ID = 'palette-scope'
const optionId = (key) => `palette-option-${key}`

const allResultsPath = (query) => `/songs?q=${encodeURIComponent(query)}&type=song`
const membersPath = (query) => `/members?q=${encodeURIComponent(query)}`
const memberSub = (member) => `리뷰 ${member.reviewCount.toLocaleString()} · 팔로워 ${member.followerCount.toLocaleString()}`
const listSub = (list) => [list.owner?.username, list.ranked ? '순위' : null, `${list.itemCount.toLocaleString()}개`, `좋아요 ${list.likeCount.toLocaleString()}`]
    .filter(Boolean).join(' · ')

// 키보드가 올라온 휴대폰에서 디깅 줄이 가려지지 않도록 적게
const POPULAR_SIZE = 4

// 전체 탭은 묶음마다 몇 개씩, 고른 탭은 그 묶음을 더 많이. 회원·리스트는 하나 더 받아 '10+' 여부 판단.
// none·hint는 받침에 맞춘 조사까지 포함
const SHOWN_MORE = 10
const FETCH_SIZE = SHOWN_MORE + 1
const SCOPES = [
    { key: 'all', label: '전체', none: '결과가', hint: '곡, 아티스트, 앨범, 회원, 리스트 이름을', placeholder: PALETTE_ALL_PLACEHOLDER, limits: { album: 5, song: 6, artist: 3, person: 3, list: 3 } },
    { key: 'music', label: '음악', none: '음악이', hint: '곡, 아티스트, 앨범 이름을', placeholder: '곡, 아티스트, 앨범 이름', limits: { album: 10, song: 12, artist: 3 } },
    { key: 'people', label: '회원', none: '회원이', hint: '회원 사용자 이름을', placeholder: '사용자 이름', limits: { person: SHOWN_MORE }, failed: '회원을' },
    { key: 'lists', label: '리스트', none: '리스트가', hint: '리스트 제목을', placeholder: '리스트 제목', limits: { list: SHOWN_MORE }, failed: '리스트를' },
]

const GROUPS = [
    // 제목은 추천 곡인지 인기 곡인지에 따라 달라 그릴 때 채움
    { id: 'palette-popular', kind: 'popular', unit: '개' },
    { id: 'palette-match', title: '아티스트', kind: 'match', unit: '명' },
    { id: 'palette-best', title: '가장 잘 맞는 결과', kind: 'best', unit: '개' },
    { id: 'palette-songs', title: '곡', kind: 'song', unit: '개' },
    { id: 'palette-artists', title: '아티스트', kind: 'artist', unit: '명' },
    { id: 'palette-albums', title: '앨범', kind: 'album', unit: '개' },
    { id: 'palette-people', title: '회원', kind: 'person', unit: '명' },
    { id: 'palette-lists', title: '리스트', kind: 'list', unit: '개' },
]

const GROUP_TITLE_CLASS = 'px-4 pb-1 pt-3 text-sm font-semibold text-mb-text-2'

// 전체 탭에서 묶음이 놓이는 순서. 아티스트 묶음은 곡에서 뽑으므로 곡과 함께 옴
const SECTIONS = [['songs', 'song'], ['albums', 'album'], ['people', 'person'], ['lists', 'list']]

// 앞 묶음이 오기 전에 뒤 묶음을 보이면 보던 줄이 아래로 밀리므로, 아직 오지 않은 첫 묶음부터는 숨김
function readySections(loading, limits) {
    const shown = SECTIONS.filter(([, kind]) => limits[kind])
    const waiting = shown.findIndex(([name]) => loading[name])
    return new Set((waiting < 0 ? shown : shown.slice(0, waiting)).map(([name]) => name))
}

const countLabel = (items) => (items.length > SHOWN_MORE ? `${SHOWN_MORE}+` : String(items.length))

// 검색어와 제목이 같은 곡이나 앨범 하나. 앨범은 이름 끝의 '- Single', '- EP'를 떼고도 비교. 평가가 많은 쪽이고, 같으면 곡 먼저.
// 평가가 없으면 iTunes 검색 맨 앞에 온 것만(곡은 lead 표시). 원곡이 영어 제목으로 저장된 한글 검색어에서 같은 제목의 커버곡이 올라오는 것 방지
function findBest(query, songs, albums) {
    const key = titleKey(query)
    if (!key) return null
    const sameTitle = ({ title }) => titleKey(title) === key || titleKey(releaseTitle(title ?? '')) === key
    const rated = (item) => item.raw?.reviewCount ?? 0
    return [
        ...songs.filter((song) => rated(song) > 0 || song.lead),
        ...albums.filter((album, index) => rated(album) > 0 || index === 0),
    ].filter(sameTitle).sort((a, b) => rated(b) - rated(a))[0] ?? null
}

const albumOption = (album) => ({
    key: album.key,
    kind: 'album',
    to: album.to,
    label: album.title,
    sub: album.sub,
    lead: <CoverArt src={album.cover} alt="" size={40} />,
})

const songOption = (song) => ({
    key: song.key,
    kind: 'song',
    to: song.to,
    state: song.state,
    label: song.title,
    sub: song.artist,
    lead: <CoverArt src={song.cover} alt="" size={40} />,
})

// 묶음 제목에 종류가 없으므로 보조 줄 앞에 곡·앨범 표시
const bestOption = (option) => ({
    ...option,
    kind: 'best',
    sub: [option.kind === 'album' ? '앨범' : '곡', option.sub].filter(Boolean).join(' · '),
})

const artistOption = (kind, name, itunesArtistId, photos) => ({
    key: `a-${name}`,
    kind,
    to: artistSubjectPath(name, itunesArtistId),
    label: name,
    lead: <SubjectArt shape="round" name={name} photo={photos.get(itunesArtistId)} size={40} />,
})

// 리스트 카드의 커버 줄을 40px 안 2×2로 줄인 표지. 앨범 표지와 한눈에 구별됨
function ListThumb({ covers = [] }) {
    return (
        <span className="grid h-10 w-10 shrink-0 grid-cols-2 gap-px overflow-hidden rounded bg-mb-surface" aria-hidden="true">
            {Array.from({ length: 4 }, (_, index) => (
                covers[index]
                    ? <img key={index} src={covers[index]} alt="" loading="lazy" decoding="async" className="h-full w-full bg-mb-surface-2 object-cover" />
                    : <span key={index} className="bg-mb-surface-2" />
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
            <p id={id} className={GROUP_TITLE_CLASS}>{title}</p>
            {children}
        </div>
    )
}

function SkeletonRow() {
    return (
        <div className="flex min-h-14 items-center gap-3 px-4 py-2">
            <Skeleton containerClassName="flex h-10 w-10 shrink-0" height={40} borderRadius={6} />
            <div className="min-w-0 flex-1">
                <span className="flex h-6 items-center"><Skeleton containerClassName="w-2/5" height={14} /></span>
                <span className="flex h-5 items-center"><Skeleton containerClassName="w-1/4" height={12} /></span>
            </div>
        </div>
    )
}

// 곡과 디깅 줄을 받은 뒤와 같은 높이로 자리를 잡아 창이 출렁이지 않음
function PopularSkeleton() {
    return (
        <div className="pb-2" aria-hidden="true">
            <p className={GROUP_TITLE_CLASS}><Skeleton width={110} /></p>
            {Array.from({ length: POPULAR_SIZE }, (_, i) => <SkeletonRow key={i} />)}
            <div className="mt-2 border-t border-mb-border pt-2"><SkeletonRow /></div>
        </div>
    )
}

// 열 때마다 새로 마운트해 입력값·활성 행·탭을 처음 상태로 시작.
// seed는 청크를 받는 동안 대체 입력칸에 친 글자와 커서. 있으면 거기서 이어 가고 이미 떠 있던 창이라 등장 전환 생략
export default function CommandPalette({ onClose, seed = null }) {
    const navigate = useNavigate()
    const { user } = useAuth()
    const dialogRef = useRef(null)
    const inputRef = useRef(null)
    const listRef = useRef(null)
    const indicatorRef = useRef(null)
    const rowRefs = useRef(new Map())
    const lastSignature = useRef('')
    const lastFollowed = useRef('')
    const [query, setQuery] = useState(() => seed?.query ?? '')
    const [scopeKey, setScopeKey] = useState('all')
    const [recents, setRecents] = useState(readRecentSearches)
    const [activeKey, setActiveKey] = useState(null)
    const trimmed = query.trim()
    const scope = SCOPES.find((item) => item.key === scopeKey)
    // 탭을 바꿔도 다시 요청하지 않도록 가장 많이 보여 주는 탭 기준으로 한 번에 받음
    const { query: resultQuery, albums, songs, artists, namedArtist, people, lists, loading, error, songsError, albumsError, peopleError, listsError, stale, retry } = useSearchResults(query, {
        albumLimit: SCOPES[1].limits.album,
        songLimit: SCOPES[1].limits.song,
        artist: true,
        people: FETCH_SIZE,
        lists: FETCH_SIZE,
    })
    // 지금 입력이 아니라 결과를 받은 검색어와 비교. 새 결과가 오기 전에 줄이 먼저 옮겨 다니지 않음
    const { match, others } = useMemo(() => splitArtists(resultQuery, artists, songs, namedArtist), [resultQuery, artists, songs, namedArtist])
    const artistIds = useMemo(() => artistIdsByName(songs), [songs])
    const matchId = match ? match.itunesArtistId ?? artistIds.get(match.name) : undefined
    const photos = useArtistPhotos([matchId, ...others.map((name) => artistIds.get(name))])
    const best = useMemo(() => (match ? null : findBest(resultQuery, songs, albums)), [match, resultQuery, songs, albums])

    const music = scope.key === 'all' || scope.key === 'music'
    const ready = useMemo(() => readySections(loading, scope.limits), [loading, scope])
    const partial = trimmed !== '' && SECTIONS.some(([name, kind]) => scope.limits[kind] && !ready.has(name))
    const popular = useFeaturedSongs(recents.length === 0 ? POPULAR_SIZE : null)
    const browsing = !trimmed && recents.length === 0 && music
    const popularSongs = popular.songs

    const options = useMemo(() => {
        if (browsing) {
            if (popularSongs.length === 0) return []
            return [
                ...popularSongs.map((song) => ({
                    key: `p-${song.id}`,
                    kind: 'popular',
                    to: `/songs/${song.itunesTrackId}`,
                    label: song.title,
                    sub: song.artist,
                    lead: <CoverArt src={song.imageUrl} alt="" size={40} />,
                })),
                {
                    key: 'dig',
                    kind: 'dig',
                    to: '/dig',
                    label: '디깅',
                    sub: '모르는 곡을 30초씩 들어 보세요',
                    // 곡 줄과 글자 왼쪽 선을 맞추는 커버 크기 칸
                    lead: (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center text-mb-text-2">
                            <Disc3 className="h-5 w-5" aria-hidden="true" />
                        </span>
                    ),
                },
            ]
        }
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
        return [
            ...(match && limit('artist') > 0 ? [artistOption('match', match.name, matchId, photos)] : []),
            ...(best && music ? [bestOption(albums.includes(best) ? albumOption(best) : songOption(best))] : []),
            ...songs.filter((song) => song !== best).slice(0, limit('song')).map(songOption),
            ...others.slice(0, limit('artist')).map((name) => artistOption('artist', name, artistIds.get(name), photos)),
            ...(ready.has('albums') ? albums : []).filter((album) => album !== best).slice(0, limit('album')).map(albumOption),
            ...(ready.has('people') ? people : []).slice(0, limit('person')).map((member) => ({
                key: `u-${member.id}`,
                kind: 'person',
                to: user?.username === member.username ? '/profile' : `/users/${member.id}`,
                label: member.username,
                sub: memberSub(member),
                lead: <Avatar name={member.username} path={member.avatarPath} size={40} />,
            })),
            ...(ready.has('lists') ? lists : []).slice(0, limit('list')).map((list) => ({
                key: `l-${list.id}`,
                kind: 'list',
                to: `/lists/${list.id}`,
                label: list.title,
                sub: listSub(list),
                lead: <ListThumb covers={list.previewImages} />,
            })),
            // 음악 전체 결과와 섞이지 않도록 회원 전체는 따로 한 행
            ...(limit('person') > 0 && ready.has('people') && people.length > 0 ? [{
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
    }, [browsing, popularSongs, trimmed, recents, match, matchId, best, others, artistIds, photos, albums, songs, people, lists, ready, user, scope, music])

    const found = trimmed !== '' && !stale
    const activeIndex = Math.max(0, options.findIndex((option) => option.key === activeKey))
    const active = options[activeIndex]

    // 검색 중에는 이전 검색어의 숫자를 보이지 않게 숨기되 자리는 남겨, 가운데 정렬된 탭 이름이 흔들리지 않음.
    // 음악은 그 탭에 나오는 곡·아티스트·앨범 줄 수. 전체는 나머지 탭의 합이라 숫자 없음
    const scopeItems = useMemo(() => SCOPES.map((item) => {
        const items = {
            music: [...songs, ...(match ? [match] : []), ...others, ...albums],
            people,
            lists,
        }[item.key]
        const failed = { music: songsError || albumsError, people: peopleError, lists: listsError }[item.key]
        const arrived = found && !SECTIONS.some(([name, kind]) => item.limits[kind] && loading[name])
        if (!items || !trimmed || error || failed) return { key: item.key, label: item.label }
        return {
            key: item.key,
            label: (
                <>
                    {item.label}{' '}
                    <span className={`text-sm font-normal text-mb-text-2 ${arrived ? '' : 'invisible'}`}>{countLabel(items)}</span>
                </>
            ),
        }
    }), [albums, songs, match, others, people, lists, loading, trimmed, found, error, songsError, albumsError, peopleError, listsError])
    // 회원·리스트 검색만 실패하면 그 탭에서만 오류로 알림. 전체 탭은 남은 묶음을 그대로 보임
    const scopeFailed = (scope.key === 'people' && peopleError) || (scope.key === 'lists' && listsError)
    const musicFailure = music ? searchFailureText({ songs, songsError, albumsError }) : ''

    const requestClose = () => dialogRef.current?.close()

    // DialogShell이 입력칸에 초점을 준 뒤라 커서 위치만 이어 놓음
    useEffect(() => {
        if (!seed) return
        const end = seed.query.length
        inputRef.current?.setSelectionRange(seed.selectionStart ?? end, seed.selectionEnd ?? end, seed.selectionDirection ?? 'none')
    }, [seed])

    // 누른 단추가 로딩 표시로 바뀌어 사라지므로 초점은 입력칸으로
    const retrySearch = () => {
        retry()
        inputRef.current?.focus()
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
        // 뒤 묶음이 늦게 도착할 때마다 맨 위 활성 행으로 되돌아가지 않도록 활성 행이 바뀐 때만 따라감
        const followed = `${resultQuery}|${scope.key}|${active.key}`
        if (followed === lastFollowed.current) return
        lastFollowed.current = followed
        row.scrollIntoView({ block: 'nearest' })
    }, [active, options, resultQuery, scope])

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
        } else if (event.key === 'Delete' && active?.kind === 'recent') {
            event.preventDefault()
            setRecents(removeRecentSearch(active.term))
        }
    }

    const groups = GROUPS
        .map((group) => ({
            ...group,
            title: group.kind === 'popular' ? popular.title : group.kind === 'artist' && match ? '다른 아티스트' : group.title,
            rows: options.filter((option) => option.kind === group.kind),
        }))
        .filter((group) => group.rows.length > 0)
    const showsRecents = !trimmed && options.length > 0 && !browsing
    const anyResult = trimmed !== '' && groups.length > 0
    const loadingEmpty = trimmed !== '' && stale && !anyResult
    const loadingPopular = browsing && popular.state === 'loading'
    const noMatch = found && !partial && !error && !scopeFailed && !musicFailure && !anyResult
    const footerOptions = options.filter((option) => ['members', 'all', 'dig'].includes(option.kind))
    const counts = groups.map((group) => `${group.title} ${group.rows.length}${group.unit}`).join(', ')
    const summary = counts && `${scope.label} 탭: ${counts}`
    const status = !trimmed
        ? summary
        : stale || partial ? '검색 중입니다'
            : error || scopeFailed ? '검색하지 못했습니다'
                : noMatch ? `‘${trimmed}’에 맞는 ${scope.none} 없습니다`
                    : summary

    return (
        <DialogShell
            ref={dialogRef}
            {...PALETTE_DIALOG}
            initialFocusRef={inputRef}
            className={seed ? `${PALETTE_DIALOG.className} mb-dialog-instant` : PALETTE_DIALOG.className}
            onClose={onClose}
            aria-label="검색"
        >
            <div className={PALETTE_BODY_CLASS}>
                <div className={PALETTE_INPUT_ROW_CLASS}>
                    <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        aria-expanded={options.length > 0}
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
                        className={PALETTE_INPUT_CLASS}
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
                    <PaletteCloseButton onClick={requestClose} />
                </div>
                <Tabs label="검색 범위" idBase={SCOPE_ID} value={scope.key} onChange={changeScope} items={scopeItems} fill className="shrink-0" />

                <div {...tabPanelProps(SCOPE_ID, scope.key)} className="min-h-0 flex-1 overflow-y-auto md:max-h-[420px]">
                    {!trimmed && options.length === 0 && !loadingPopular && (
                        <p className="px-4 py-8 text-center text-mb-text-2">{scope.hint} 입력하세요</p>
                    )}
                    {loadingPopular && <PopularSkeleton />}
                    {loadingEmpty && (
                        <div className="space-y-3 px-4 py-4" aria-hidden="true">
                            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={40} borderRadius={4} />)}
                        </div>
                    )}
                    {noMatch && (
                        <p className="px-4 py-4 text-mb-text-2">‘{trimmed}’에 맞는 {scope.none} 없습니다</p>
                    )}
                    {found && error && (
                        <div className="flex items-center gap-2 px-4 pt-4">
                            <ErrorNotice>검색하지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
                            <Button variant="ghost" className="h-11 shrink-0 px-3" onClick={retrySearch}>다시 시도</Button>
                        </div>
                    )}
                    {found && !error && musicFailure && (
                        <div className="flex items-center gap-2 px-4 pt-3">
                            <ErrorNotice>{musicFailure}</ErrorNotice>
                            <Button variant="ghost" className="h-11 shrink-0 px-3" onClick={retrySearch}>다시 시도</Button>
                        </div>
                    )}
                    {found && !error && scopeFailed && (
                        <div className="flex items-center gap-2 p-4">
                            <ErrorNotice>{scope.failed} 찾지 못했습니다. 검색어를 다시 입력해 보세요.</ErrorNotice>
                            <Button variant="ghost" className="h-11 shrink-0 px-3" onClick={retrySearch}>다시 시도</Button>
                        </div>
                    )}

                    <div className={`relative pb-2 ${options.length === 0 ? 'hidden' : ''}`}>
                        <div
                            ref={indicatorRef}
                            aria-hidden="true"
                            className="mb-cmd-active pointer-events-none absolute inset-x-0 top-0 bg-mb-accent-soft opacity-0"
                        />
                        {showsRecents && <p id="palette-recent" className={GROUP_TITLE_CLASS}>최근 검색</p>}
                        {/* listbox는 option만 가질 수 있어 최근 검색 지우기 단추는 목록 밖 옆 칸에 둠. 칸 높이를 행 높이(h-14)에 맞춰 같은 줄에 보임 */}
                        <div className="flex">
                            <div
                                id={LISTBOX_ID}
                                ref={listRef}
                                role="listbox"
                                aria-label={trimmed ? `${scope.label} 검색 결과` : showsRecents ? undefined : `${popular.title}과 디깅`}
                                aria-labelledby={showsRecents ? 'palette-recent' : undefined}
                                aria-busy={stale || partial || undefined}
                                className="min-w-0 flex-1"
                            >
                                {showsRecents && options.map((option) => (
                                    <OptionRow
                                        key={option.key}
                                        option={option}
                                        active={option.key === active?.key}
                                        onSelect={() => go(option)}
                                        onHover={() => setActiveKey(option.key)}
                                        rowRef={(node) => { if (node) rowRefs.current.set(option.key, node); else rowRefs.current.delete(option.key) }}
                                    />
                                ))}
                                {!showsRecents && (
                                    <>
                                        {groups.map((group) => (
                                            <Group key={group.id} id={group.id} title={group.title}>
                                                {group.rows.map((option) => (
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
                                        ))}
                                        {found && partial && (
                                            <div className="pt-2" aria-hidden="true">
                                                <SkeletonRow />
                                                <SkeletonRow />
                                            </div>
                                        )}
                                        {footerOptions.length > 0 && (
                                            <div role="group" aria-label="더 보기" className={groups.length > 0 ? 'mt-2 border-t border-mb-border pt-2' : ''}>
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
                            {showsRecents && (
                                <div className="shrink-0 pr-2">
                                    {options.map((option) => (
                                        <div key={option.key} className="flex h-14 items-center">
                                            <button
                                                type="button"
                                                onClick={() => setRecents(removeRecentSearch(option.term))}
                                                aria-label={`최근 검색 ${option.term} 지우기`}
                                                className="relative z-10 flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                                            >
                                                <X className="h-4 w-4" aria-hidden="true" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <p className="hidden shrink-0 gap-4 border-t border-mb-border px-4 py-2 text-sm text-mb-text-2 md:flex" aria-hidden="true">
                    <span><kbd className="mb-kbd">↑</kbd> <kbd className="mb-kbd">↓</kbd> 이동</span>
                    <span><kbd className="mb-kbd">Enter</kbd> 열기</span>
                    <span><kbd className="mb-kbd">Esc</kbd> 닫기</span>
                </p>
                <div className="sr-only" role="status" aria-live="polite">{status}</div>
            </div>
        </DialogShell>
    )
}
