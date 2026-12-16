import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Clock, ListPlus, Star } from 'lucide-react'
import { addListenLater } from '../api/listens'
import ArtistSongRow from '../components/artist/ArtistSongRow'
import useSongPreview from '../components/artist/useSongPreview'
import AddToListDialog from '../components/lists/AddToListDialog'
import MusicReviewDialog from '../components/review/MusicReviewDialog'
import {
    ActionSheet, Button, EmptyState, ErrorNotice, PageHead, PreviewCredit, SegmentedControl, Skeleton,
} from '../components/ui'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { SONG_SORTS, isRated, sortSongs } from '../utils/artistSongs'
import { logError } from '../utils/logError'
import { loginMessage, loginPromptState } from '../utils/loginPrompt'
import { loadMyStatus } from '../utils/musicReview'
import NotFoundPage from './NotFoundPage'

const NO_SONGS = []
const SKELETON_ROWS = 10

function RowSkeletons() {
    return (
        <div aria-hidden="true">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <div key={index} className="flex min-h-[60px] items-center gap-3 border-t border-mb-border last:border-b">
                    <Skeleton width={44} height={44} borderRadius={6} />
                    <span className="flex-1"><Skeleton width="38%" /></span>
                </div>
            ))}
        </div>
    )
}

// 아티스트 인기 곡 전체(/artists/{iTunes 아티스트 ID}/songs). 인기순은 iTunes 대표곡 순
export default function ArtistSongsPage() {
    const { artistId } = useParams()
    const location = useLocation()
    const navigate = useNavigate()
    const { user } = useAuth()
    const toast = useToast()
    const [searchParams, setSearchParams] = useSearchParams()
    const request = useApiData(`/api/artists/${artistId}/songs`)
    const songs = request.data?.songs ?? NO_SONGS
    // 아티스트 화면에서 왔으면 그 화면의 표기를 그대로 씀. iTunes 이름은 영문이라 제목이 달라질 수 있음
    const artistName = location.state?.artistName ?? request.data?.artistName ?? ''
    const heading = artistName ? `${artistName}의 인기 곡` : '인기 곡'
    useDocumentTitle(heading)

    // 평가된 곡이 없으면 평점순이 인기순과 같으므로 고를 것이 없어 정렬을 그리지 않음
    const hasRated = songs.some(isRated)
    const sort = hasRated && searchParams.get('sort') === 'rating' ? 'rating' : 'popular'
    const sorted = useMemo(() => sortSongs(songs, sort), [songs, sort])
    const previewOf = useSongPreview(sorted)

    // 기본값(인기순)은 주소에서 뺌
    const changeSort = (next) => setSearchParams(next === 'rating' ? { sort: next } : {}, { replace: true, state: location.state })

    // { song, anchor: 누른 ⋯ 단추 }
    const [menu, setMenu] = useState(null)
    const [listSong, setListSong] = useState(null)
    const [picked, setPicked] = useState(null)

    // 로그인한 뒤 이 목록으로 복귀
    const withLogin = (song, message, action) => (user ? action : () => navigate('/login', {
        state: loginPromptState(location, { title: song.title, cover: song.imageUrl }, message),
    }))

    const openReview = async (song) => {
        const option = {
            kind: 'song',
            key: String(song.itunesTrackId),
            itunesId: song.itunesTrackId,
            title: song.title,
            artist: song.artist,
            cover: song.imageUrl,
            raw: song,
        }
        try {
            setPicked({ ...option, ...(await loadMyStatus(option)) })
        } catch (error) {
            logError('Song review status failed', error)
            toast('평가 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        }
    }

    const saveForLater = async (song) => {
        try {
            await addListenLater('SONG', song.itunesTrackId)
            toast('나중에 듣기에 담았습니다.', { action: { label: '나중에 듣기 보기', to: '/profile', state: { tab: 'listenLater' } } })
        } catch (error) {
            logError('Song listen later failed', error)
            toast(error.response?.data?.message || '나중에 듣기에 담지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        }
    }

    const menuItems = (song) => [
        { key: 'review', label: '평가하기', leading: <Star className="h-4 w-4" aria-hidden="true" />, onClick: withLogin(song, loginMessage.rate('이 곡'), () => openReview(song)) },
        { key: 'addToList', label: '리스트에 담기', leading: <ListPlus className="h-4 w-4" aria-hidden="true" />, onClick: withLogin(song, loginMessage.addToList('이 곡'), () => setListSong(song)) },
        { key: 'listenLater', label: '나중에 듣기', leading: <Clock className="h-4 w-4" aria-hidden="true" />, onClick: withLogin(song, loginMessage.listenLater('이 곡'), () => saveForLater(song)) },
    ].map((item) => ({ ...item, disabled: !song.itunesTrackId }))

    if (request.errorStatus === 404) return <NotFoundPage />

    const ready = Boolean(request.data)
    const failed = !ready && request.state === 'error'

    return (
        <div className="mx-auto max-w-[1200px] px-5 pb-8 md:px-10 md:pb-16">
            <PageHead
                // 뒤로 줄 대신 제목의 이름이 아티스트 화면 링크(세트리스트 상세와 같은 방식)
                title={artistName ? (
                    <>
                        <Link to={`/artists/${encodeURIComponent(artistName)}?id=${artistId}`} className="rounded hover:underline">{artistName}</Link>
                        의 인기 곡
                    </>
                ) : heading}
            >
                {hasRated && (
                    <SegmentedControl label="정렬" items={SONG_SORTS} value={sort} onChange={changeSort} className="w-full sm:w-fit" />
                )}
            </PageHead>

            {(failed || request.data?.partial) && (
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <ErrorNotice>{failed ? '인기 곡을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' : '일부 곡만 불러왔습니다. 잠시 후 다시 시도해 주세요.'}</ErrorNotice>
                    <Button variant="ghost" className="px-3" loading={request.state === 'loading'} onClick={request.retry}>다시 시도</Button>
                </div>
            )}

            {!ready && !failed && <div aria-busy="true"><RowSkeletons /></div>}

            {ready && songs.length === 0 && (
                <EmptyState title="인기 곡이 없습니다" description="이 아티스트의 곡을 찾지 못했습니다." actionLabel="음악 찾기" actionTo="/songs" />
            )}

            {songs.length > 0 && (
                <>
                    <ul aria-label={heading}>
                        {sorted.map((song) => (
                            <ArtistSongRow
                                key={song.itunesTrackId ?? `id-${song.id}`}
                                song={song}
                                preview={previewOf(song)}
                                onMenu={(event) => setMenu({ song, anchor: event.currentTarget })}
                            />
                        ))}
                    </ul>
                    <PreviewCredit className="mt-3 block text-right" />
                </>
            )}

            {menu && (
                <ActionSheet
                    key={menu.song.itunesTrackId ?? `id-${menu.song.id}`}
                    anchor={menu.anchor}
                    align="right"
                    title={menu.song.title}
                    sub={menu.song.artist}
                    cover={menu.song.imageUrl}
                    items={menuItems(menu.song)}
                    onClose={() => setMenu(null)}
                />
            )}
            {listSong && (
                <AddToListDialog
                    type="SONG"
                    itunesId={listSong.itunesTrackId}
                    target={{ title: listSong.title, sub: listSong.artist, cover: listSong.imageUrl }}
                    onClose={() => setListSong(null)}
                />
            )}
            {picked && <MusicReviewDialog picked={picked} onSaved={request.retry} onClose={() => setPicked(null)} />}
        </div>
    )
}
