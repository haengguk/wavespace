import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, Clock, Disc3, Link2, PencilLine, Play, Share2 } from 'lucide-react'
import { addListenLater, removeListenLater } from '../../api/listens'
import { useAuth } from '../../context/authState'
import { usePlayer } from '../../context/playerState'
import { useToast } from '../../context/toastState'
import { useApiData } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import AddToListDialog from '../lists/AddToListDialog'
import { ActionList, ErrorNotice, IconSwap, NowPlayingBars, SwapText } from '../ui'

const COPIED_MS = 2000

// 같은 이름의 다른 아티스트와 섞이지 않고 OG 미리보기가 붙도록 주소창 값 대신 ID가 든 주소로 공유
const artistShareUrl = (artistName, artistId) =>
    `${window.location.origin}/artists/${encodeURIComponent(artistName)}${artistId ? `?id=${artistId}` : ''}`

// 아티스트 사이드 상호작용: 내 행동(리뷰·나중에 듣기·리스트) → 듣기 → 바깥으로(복사·공유).
// artistId: 확인된 iTunes 아티스트 ID, idSettled: 프로필 조회가 끝나 ID 확인 여부가 정해진 상태,
// preview: useArtistPreview 결과. 미리듣기 출처를 표기하는 정보 카드와 공유
export default function ArtistSideActions({ artistName, artistId, idSettled, preview, reviews }) {
    const { user } = useAuth()
    const player = usePlayer()
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()
    // /api/artists/** 조회는 공개 경로라 로그인 사용자 상태는 따로 조회
    const status = useApiData(user && artistId ? `/api/users/me/artists/${artistId}/status` : null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    const [listenLaterBusy, setListenLaterBusy] = useState(false)
    const [copied, setCopied] = useState(false)
    const [error, setError] = useState('')
    const copiedTimerRef = useRef(null)
    useEffect(() => () => window.clearTimeout(copiedTimerRef.current), [])

    const unavailable = idSettled && !artistId
    const shareUrl = artistShareUrl(artistName, artistId)
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

    const previewCurrent = Boolean(preview) && player.isCurrent(preview.id)
    const previewPlaying = previewCurrent && player.playing
    const togglePreview = () => {
        if (!preview) return
        if (previewCurrent) player.toggle()
        else player.play([preview])
    }

    const copyLink = async () => {
        setError('')
        try {
            await navigator.clipboard.writeText(shareUrl)
            setCopied(true)
            window.clearTimeout(copiedTimerRef.current)
            copiedTimerRef.current = window.setTimeout(() => setCopied(false), COPIED_MS)
        } catch (copyError) {
            logError('Copy failed', copyError)
            setError('링크를 복사하지 못했습니다.')
        }
    }

    const share = async () => {
        try {
            await navigator.share({ title: artistName, url: shareUrl })
        } catch (shareError) {
            // 공유 창을 닫은 것은 실패가 아님. 그 밖의 실패는 링크 복사로 대신
            if (shareError?.name === 'AbortError') return
            logError('Share failed', shareError)
            copyLink()
        }
    }

    // 로그인 후 이 아티스트 화면으로 복귀
    const requireLogin = () => navigate('/login', { state: { from: location } })

    const listenLater = Boolean(user) && Boolean(status.data?.listenLater)

    const toggleListenLater = async () => {
        if (!user) {
            requireLogin()
            return
        }
        if (listenLaterBusy) return
        const next = !listenLater
        setListenLaterBusy(true)
        setError('')
        try {
            if (next) await addListenLater('ARTIST', artistId)
            else await removeListenLater('ARTIST', artistId)
            status.retry()
            if (next) {
                toast('나중에 듣기에 담았습니다.', { action: { label: '나중에 듣기 보기', to: '/profile', state: { tab: 'listenLater' } } })
            } else {
                toast('나중에 듣기에서 뺐습니다.')
            }
        } catch (listenLaterError) {
            logError('Artist listen later failed', listenLaterError)
            setError(listenLaterError.response?.data?.message || '나중에 듣기에 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setListenLaterBusy(false)
        }
    }

    const openListDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        setListDialogOpen(true)
    }

    const writeLabel = !user ? '로그인하고 평가하기' : reviews.myReview ? '내 평가 수정' : '리뷰 쓰기'

    const items = [
        {
            key: 'review',
            label: writeLabel,
            leading: <PencilLine className="h-4 w-4" aria-hidden="true" />,
            onClick: reviews.openDialog,
            disabled: !artistId,
        },
        {
            key: 'listenLater',
            label: listenLater ? '나중에 듣기 해제' : '나중에 듣기',
            leading: <Clock className="h-4 w-4" aria-hidden="true" />,
            onClick: toggleListenLater,
            active: listenLater,
            disabled: !artistId,
        },
        { key: 'addToList', label: '리스트에 담기', onClick: openListDialog, disabled: !artistId },
        preview === null
            ? { key: 'preview', label: '미리듣기 없음', disabled: true }
            : {
                key: 'preview',
                label: previewPlaying ? '미리듣기 일시정지' : '대표곡 미리듣기',
                leading: previewPlaying
                    ? <NowPlayingBars className="text-mb-accent-text" />
                    : <Play className="h-4 w-4 fill-current" aria-hidden="true" />,
                onClick: togglePreview,
                disabled: preview === undefined,
            },
        // 이 아티스트와 비슷한 아티스트의 곡으로만 한 판. 비로그인은 디깅 소개 화면에서 로그인 뒤 같은 주소로 돌아옴
        artistId
            ? { key: 'dig', label: '이 아티스트에서 디깅', leading: <Disc3 className="h-4 w-4" aria-hidden="true" />, to: `/dig?seed=artist:${artistId}` }
            : { key: 'dig', label: '이 아티스트에서 디깅', leading: <Disc3 className="h-4 w-4" aria-hidden="true" />, disabled: true },
        {
            key: 'copy',
            label: <SwapText>{copied ? '복사됨' : '링크 복사'}</SwapText>,
            leading: <IconSwap from={Link2} to={Check} done={copied} />,
            onClick: copyLink,
        },
        ...(canShare ? [{ key: 'share', label: '공유', leading: <Share2 className="h-4 w-4" aria-hidden="true" />, onClick: share }] : []),
    ]

    return (
        <>
            <ActionList items={items} />
            {unavailable && (
                <p className="mt-2 text-sm text-mb-text-2">아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.</p>
            )}
            <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
            {error && <ErrorNotice className="mt-2">{error}</ErrorNotice>}
            {listDialogOpen && (
                <AddToListDialog
                    type="ARTIST"
                    itunesId={Number(artistId)}
                    targetTitle={artistName}
                    onClose={() => setListDialogOpen(false)}
                />
            )}
        </>
    )
}
