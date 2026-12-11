import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Clock, Disc3, Link2, ListPlus, MoreHorizontal, Play, Share2, Star } from 'lucide-react'
import { addListenLater, removeListenLater } from '../../api/listens'
import { useAuth } from '../../context/authState'
import { usePlayer } from '../../context/playerState'
import { useToast } from '../../context/toastState'
import { useApiData } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import AddToListDialog from '../lists/AddToListDialog'
import { ActionSheet, Button, ErrorNotice, NowPlayingBars, RoundButton } from '../ui'

// 같은 이름의 다른 아티스트와 섞이지 않고 OG 미리보기가 붙도록 주소창 값 대신 ID가 든 주소로 공유
const artistShareUrl = (artistName, artistId) =>
    `${window.location.origin}/artists/${encodeURIComponent(artistName)}${artistId ? `?id=${artistId}` : ''}`

// 아티스트 머리의 버튼 줄: 평가(주) · 미리듣기(선) · 리스트에 담기 · 나중에 듣기 · 동작 더 보기(디깅·복사·공유).
// artistId: 확인된 iTunes 아티스트 ID, idSettled: 프로필 조회가 끝나 ID 확인 여부가 정해진 상태,
// preview: useArtistPreview 결과. 미리듣기 출처를 표기하는 정보 카드와 공유
export default function ArtistHeadActions({ artistName, artistId, idSettled, preview, reviews }) {
    const { user } = useAuth()
    const player = usePlayer()
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()
    // /api/artists/** 조회는 공개 경로라 로그인 사용자 상태는 따로 조회
    const status = useApiData(user && artistId ? `/api/users/me/artists/${artistId}/status` : null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    const [sheetOpen, setSheetOpen] = useState(false)
    const [listenLaterBusy, setListenLaterBusy] = useState(false)
    const [error, setError] = useState('')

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

    // 누르면 동작 시트가 닫히므로 결과는 토스트로
    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl)
            toast('링크를 복사했습니다.')
        } catch (copyError) {
            logError('Copy failed', copyError)
            toast('링크를 복사하지 못했습니다. 주소창의 링크를 직접 복사해 주세요.', { tone: 'error' })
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

    const dig = { key: 'dig', label: '이 아티스트에서 디깅', leading: <Disc3 className="h-4 w-4" aria-hidden="true" /> }
    const moreItems = [
        // 이 아티스트와 비슷한 아티스트의 곡으로만 한 판. 비로그인은 디깅 소개 화면에서 로그인 뒤 같은 주소로 돌아옴
        artistId ? { ...dig, to: `/dig?seed=artist:${artistId}` } : { ...dig, disabled: true },
        { key: 'copy', label: '링크 복사', leading: <Link2 className="h-4 w-4" aria-hidden="true" />, onClick: copyLink },
        ...(canShare ? [{ key: 'share', label: '공유', leading: <Share2 className="h-4 w-4" aria-hidden="true" />, onClick: share }] : []),
    ]

    return (
        <>
            <div className="flex flex-col items-center gap-3 md:flex-row md:flex-wrap">
                <div className="flex w-full gap-2.5 md:w-auto">
                    <Button
                        variant="cover"
                        size="lg"
                        className="flex-1 md:min-w-[132px] md:flex-none"
                        onClick={reviews.openDialog}
                        disabled={unavailable}
                    >
                        <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                        {reviews.writeLabel}
                    </Button>
                    {preview !== null && (
                        <Button
                            variant="coverLine"
                            size="lg"
                            className="flex-1 md:min-w-[132px] md:flex-none"
                            onClick={togglePreview}
                            disabled={preview === undefined}
                            aria-label={previewPlaying ? '대표곡 미리듣기 일시정지' : '대표곡 미리듣기'}
                        >
                            {previewPlaying ? <NowPlayingBars /> : <Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                            {previewPlaying ? '일시정지' : '미리듣기'}
                        </Button>
                    )}
                </div>
                <div className="flex gap-2.5">
                    <RoundButton tone="cover" label="리스트에 담기" onClick={openListDialog} disabled={!artistId}>
                        <ListPlus aria-hidden="true" />
                    </RoundButton>
                    <RoundButton
                        tone="cover"
                        label={listenLater ? '나중에 듣기 해제' : '나중에 듣기'}
                        active={listenLater}
                        onClick={toggleListenLater}
                        disabled={!artistId || listenLaterBusy}
                    >
                        <Clock aria-hidden="true" />
                    </RoundButton>
                    <RoundButton tone="cover" label="동작 더 보기" aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>
                        <MoreHorizontal aria-hidden="true" />
                    </RoundButton>
                </div>
            </div>
            {unavailable && (
                <p className="mt-3 text-sm text-mb-text-2">아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.</p>
            )}
            {/* 빨간 오류 글자는 색·사진 머리 위에서 대비가 모자라 흰 면 위에 */}
            {error && <ErrorNotice className="mt-3 rounded-md bg-white px-2.5 py-1.5 text-left">{error}</ErrorNotice>}
            {sheetOpen && <ActionSheet title={artistName} sub="아티스트" items={moreItems} onClose={() => setSheetOpen(false)} />}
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
