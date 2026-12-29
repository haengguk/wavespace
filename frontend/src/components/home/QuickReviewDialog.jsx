import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, LoaderCircle, Search, X } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { useSearchResults } from '../../hooks/useSearchResults'
import { logError } from '../../utils/logError'
import { loadMyStatus, songPayload } from '../../utils/musicReview'
import { searchFailureText } from '../../utils/searchResults'
import MusicReviewDialog from '../review/MusicReviewDialog'
import { CoverArt, DialogShell, ErrorNotice, PlayButton, PreviewCredit, Skeleton } from '../ui'
import { useMissingPreviews, usePickerPreviews } from './usePickerPreviews'
import { MAX_SUGGESTIONS, useHereSuggestion, useReviewSuggestions } from './useReviewSuggestions'

const ICON_BUTTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text'
const GROUP_TITLE = 'px-4 pb-1 text-sm font-semibold text-mb-text-2'

function ResultRow({ option, busy, disabled, preview, onPick }) {
    // 제목이 같은 곡이 나란히 나오므로 아티스트까지 넣어 구분
    const previewLabel = `${[option.title, option.artist].filter(Boolean).join(' ')} 미리듣기`
    return (
        <li className="group relative">
            <button
                type="button"
                onClick={() => onPick(option)}
                disabled={disabled}
                aria-busy={busy || undefined}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left group-hover:bg-mb-surface-2 disabled:cursor-default disabled:group-hover:bg-transparent"
            >
                <CoverArt src={option.cover} alt="" size={48} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-mb-text">{option.title}</span>
                    <span className="block truncate text-sm text-mb-text-2">{option.sub}</span>
                </span>
                {busy
                    ? <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-mb-text-2" aria-hidden="true" />
                    : <ChevronRight className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />}
            </button>
            {/* 단추 안에 단추를 넣지 않도록 형제로 커버 위에 겹침. 미리듣기가 없는 곡은 커버까지 고르는 단추 */}
            {preview && (
                <span className="absolute left-4 top-1/2 h-12 w-12 -translate-y-1/2">
                    <PlayButton
                        variant="cover"
                        playing={preview.playing}
                        loaded={preview.loaded}
                        onClick={preview.toggle}
                        aria-label={preview.playing ? `${previewLabel} 일시정지` : previewLabel}
                    />
                </span>
            )}
        </li>
    )
}

// 목록이 들어올 때 창 높이가 달라지지 않도록 ResultRow와 같은 줄 높이
function SuggestionSkeleton({ title, rows = MAX_SUGGESTIONS, titleClass = '' }) {
    return (
        <div aria-hidden="true">
            <div className={`${GROUP_TITLE} ${titleClass}`}>{title ?? <Skeleton width={120} />}</div>
            {Array.from({ length: rows }, (_, index) => (
                <div key={index} className="flex h-16 items-center gap-3 px-4">
                    <Skeleton width={48} height={48} borderRadius={6} />
                    <span className="flex-1"><Skeleton width="45%" /></span>
                </div>
            ))}
        </div>
    )
}

function MusicPicker({ query, onQueryChange, here, suggestions, suggestionPreviews, onPick, onClose }) {
    const dialogRef = useRef(null)
    const inputRef = useRef(null)
    const [busyKey, setBusyKey] = useState(null)
    const [pickError, setPickError] = useState('')
    const trimmed = query.trim()
    const { query: resultQuery, albums, songs, loading, error, songsError, albumsError, stale } = useSearchResults(query)

    const requestClose = () => dialogRef.current?.close()

    const options = [
        ...songs.map((song) => ({ ...song, kind: 'song', sub: ['곡', song.artist].filter(Boolean).join(' · ') })),
        ...albums.map((album) => ({ ...album, kind: 'album', sub: ['앨범', album.sub].filter(Boolean).join(' · ') })),
    ]
    const suggested = suggestions.options
    const hereShown = here.loading || Boolean(here.option)
    const suggestionsLoading = here.loading || suggestions.loading
    const suggestionGap = hereShown ? 'pt-3' : ''
    const albumOptions = options.filter((option) => option.kind === 'album')
    const songOptions = options.filter((option) => option.kind === 'song')
    const found = trimmed !== '' && !stale
    const loadingEmpty = trimmed !== '' && (stale || loading.albums) && options.length === 0
    const failure = searchFailureText({ songs, songsError, albumsError })
    const noMatch = found && !loading.albums && !error && !failure && options.length === 0
    const foundPreviews = useMissingPreviews(found ? songOptions : [])
    const previews = usePickerPreviews(
        trimmed ? songOptions : [here.option, ...suggested].filter(Boolean),
        trimmed ? foundPreviews : suggestionPreviews,
        trimmed ? `search:${resultQuery}` : 'suggestions',
    )
    const listError = pickError || previews.error

    const pick = async (option) => {
        if (busyKey) return
        setBusyKey(option.key)
        setPickError('')
        try {
            onPick({ ...option, ...(await loadMyStatus(option)) })
        } catch (loadError) {
            logError('Quick review status failed', loadError)
            setPickError('평가 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusyKey(null)
        }
    }

    const handleKeyDown = (event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        if (found && options.length > 0) pick(options[0])
    }

    const group = (title, rows, titleClass = 'pt-3') => rows.length > 0 && (
        <section aria-label={title}>
            <h3 className={`${GROUP_TITLE} ${titleClass}`}>{title}</h3>
            <ul>
                {rows.map((option) => (
                    <ResultRow
                        key={option.key}
                        option={option}
                        busy={busyKey === option.key}
                        disabled={Boolean(busyKey)}
                        preview={previews.previewOf(option)}
                        onPick={pick}
                    />
                ))}
            </ul>
        </section>
    )

    // 출처를 적어 둔 하단 재생 막대가 창 안에서는 나오지 않음
    const credit = previews.available && <PreviewCredit className="block px-4 pt-3 text-right" />

    return (
        <DialogShell
            ref={dialogRef}
            variant="fullscreen"
            initialFocusRef={inputRef}
            sizeClass="w-[min(640px,calc(100%-32px))]"
            className="mb-auto mt-[12vh] max-h-[calc(100dvh-12vh-16px)] overflow-hidden"
            onClose={onClose}
            aria-labelledby="quick-review-title"
        >
            <div className="flex max-h-[inherit] flex-col max-md:h-full">
                <div className="grid shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center border-b border-mb-border px-2 py-1">
                    <span />
                    <h2 id="quick-review-title" className="text-center text-lead font-semibold">평가할 곡·앨범 찾기</h2>
                    <button type="button" onClick={requestClose} aria-label="닫기" className={ICON_BUTTON}>
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="shrink-0 p-4">
                    <div className="flex h-12 items-center gap-3 rounded-xl border border-mb-input-border bg-mb-surface px-3.5 focus-within:border-mb-accent">
                        <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        <input
                            type="search"
                            value={query}
                            onChange={(event) => onQueryChange(event.target.value)}
                            onKeyDown={handleKeyDown}
                            aria-label="곡, 앨범 검색"
                            placeholder="곡 또는 앨범 이름"
                            autoComplete="off"
                            spellCheck={false}
                            ref={inputRef}
                            className="h-full min-w-0 flex-1 bg-transparent text-base text-mb-text placeholder:text-mb-text-2 focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => {
                                    onQueryChange('')
                                    inputRef.current?.focus()
                                }}
                                aria-label="입력 지우기"
                                className="relative -mr-2.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-mb-text-2 before:absolute before:-inset-1 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        )}
                    </div>
                </div>

                {!trimmed && (hereShown || suggestions.loading || suggested.length > 0) && (
                    <div className="min-h-0 flex-1 overflow-y-auto pb-2 md:max-h-[456px]" aria-busy={suggestionsLoading || undefined}>
                        <ErrorNotice className="px-4 pb-3">{listError}</ErrorNotice>
                        {here.loading ? <SuggestionSkeleton title={here.title} rows={1} /> : here.option && group(here.title, [here.option], '')}
                        {suggestions.loading
                            ? <SuggestionSkeleton titleClass={suggestionGap} />
                            : group(suggestions.title, suggested, suggestionGap)}
                        {credit}
                    </div>
                )}
                {trimmed && (
                    <div className="min-h-0 flex-1 overflow-y-auto border-t border-mb-border pb-2 md:max-h-[440px]" aria-busy={stale || undefined}>
                        {loadingEmpty && (
                            <div className="space-y-3 p-4" aria-hidden="true">
                                {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={48} borderRadius={4} />)}
                            </div>
                        )}
                        {noMatch && <p className="px-4 py-6 text-center text-mb-text-2">‘{trimmed}’에 맞는 곡이나 앨범이 없습니다.</p>}
                        {found && (error || failure) && <ErrorNotice className="px-4 pt-4">{error ? '검색하지 못했습니다.' : failure} 잠시 후 다시 시도해 주세요.</ErrorNotice>}
                        <ErrorNotice className="px-4 pt-3">{listError}</ErrorNotice>
                        <div className={stale ? 'opacity-60' : ''}>
                            {group('곡', songOptions)}
                            {group('앨범', albumOptions)}
                        </div>
                        {credit}
                    </div>
                )}
                <div className="sr-only" role="status" aria-live="polite">
                    {!trimmed ? (suggestionsLoading ? '' : [
                        here.option && `${here.title} ${here.option.title}`,
                        suggested.length > 0 && `${suggestions.title} ${suggested.length}개`,
                    ].filter(Boolean).join(', '))
                        : stale || loading.albums ? '검색 중입니다'
                            : error ? '검색하지 못했습니다'
                                : noMatch ? '맞는 결과가 없습니다' : `곡 ${songOptions.length}개, 앨범 ${albumOptions.length}개`}
                </div>
            </div>
        </DialogShell>
    )
}

// 바로 평가: 검색하거나 처음 보이는 목록에서 곡·앨범을 고르면 그 자리에서 평가 창으로 넘어감. 이미 평가했으면 수정으로 엶
export default function QuickReviewDialog({ onClose }) {
    const navigate = useNavigate()
    const { user } = useAuth()
    // 평가 창에서 돌아와도 다시 요청하지 않도록 검색 단계가 아니라 여기서 받음
    const loaded = useReviewSuggestions(user?.id)
    const here = useHereSuggestion()
    const suggestions = { ...loaded, options: loaded.options.filter((option) => !here.covers(option)) }
    const suggestionPreviews = useMissingPreviews(here.loading || loaded.loading ? [] : [here.option, ...suggestions.options].filter(Boolean))
    const [query, setQuery] = useState('')
    const [picked, setPicked] = useState(null)

    const handlePick = (option) => {
        if (option.kind === 'song' && !songPayload(option.raw).itunesTrackId) {
            // iTunes 번호가 없는 옛 곡은 등록 형식을 채울 수 없어 상세 화면에서 평가
            navigate(option.to)
            onClose()
            return
        }
        setPicked(option)
    }

    if (!picked) {
        return <MusicPicker query={query} onQueryChange={setQuery} here={here} suggestions={suggestions} suggestionPreviews={suggestionPreviews} onPick={handlePick} onClose={onClose} />
    }

    return <MusicReviewDialog picked={picked} onBack={() => setPicked(null)} onClose={onClose} />
}
