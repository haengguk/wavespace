import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Clock, Disc3, Link2, ListPlus, MoreHorizontal, Play, Share2, Star } from 'lucide-react'
import { addListenLater, removeListenLater } from '../../api/listens'
import { useAuth } from '../../context/authState'
import { usePlayer } from '../../context/playerState'
import { useToast } from '../../context/toastState'
import { useApiData } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import { loginMessage, loginPromptState } from '../../utils/loginPrompt'
import AddToListDialog from '../lists/AddToListDialog'
import HeadActionError from '../song/HeadActionError'
import HeadActionRow from '../song/HeadActionRow'
import { HEAD_PILL } from '../song/headClass'
import { ActionSheet, Button, NowPlayingBars, RoundButton } from '../ui'

// 같은 이름의 다른 아티스트와 섞이지 않고 OG 미리보기가 붙도록 주소창 값 대신 ID가 든 주소로 공유
const artistShareUrl = (artistName, artistId) =>
    `${window.location.origin}/artists/${encodeURIComponent(artistName)}${artistId ? `?id=${artistId}` : ''}`

// 아티스트 머리의 버튼 줄: 평가(주) · 미리듣기(선) · 리스트에 담기 · 나중에 듣기 · 동작 더 보기(디깅·복사·공유).
// artistId: 확인된 iTunes 아티스트 ID, photo: 리스트 담기 창에 보일 아티스트 사진, idSettled: 프로필 조회가 끝나 ID 확인 여부가 정해진 상태,
// preview: useArtistPreview 결과. 미리듣기 출처를 표기하는 정보 카드와 공유
export default function ArtistHeadActions({ artistName, artistId, photo, idSettled, preview, reviews }) {
    const { user } = useAuth()
    const player = usePlayer()
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()
    // /api/artists/** 조회는 공개 경로라 로그인 사용자 상태는 따로 조회
    const status = useApiData(user && artistId ? `/api/users/me/artists/${artistId}/status` : null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    // '동작 더 보기'를 누른 단추. 열려 있는 동안만 값이 있음
    const [menuAnchor, setMenuAnchor] = useState(null)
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

    // 누르면 메뉴가 닫히므로 결과는 토스트로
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
    const requireLogin = (message) => navigate('/login', {
        state: loginPromptState(location, { title: artistName, photo, shape: 'round' }, message),
    })

    const listenLater = Boolean(user) && Boolean(status.data?.listenLater)
    // 담았는지 처음 확인하기 전. 이미 담은 아티스트를 다시 담지 않게 잠금
    const listenLaterPending = Boolean(user) && !status.data && status.state === 'loading'
    // 내 평가를 확인하기 전이나 지우는 중. 이미 쓴 리뷰를 모른 채 빈 창이 열리지 않게 잠금. 비로그인은 로그인 화면으로 이어지므로 열어 둠
    const rateLocked = Boolean(user) && (reviews.myReviewPending || reviews.myReviewDeleting)

    const toggleListenLater = async () => {
        if (!user) {
            requireLogin(loginMessage.listenLater('이 아티스트'))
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
            requireLogin(loginMessage.addToList('이 아티스트'))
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
            <HeadActionRow
                tools={(
                    <>
                        <RoundButton tone="cover" label="리스트에 담기" caption="리스트" onClick={openListDialog} disabled={!artistId}>
                            <ListPlus aria-hidden="true" />
                        </RoundButton>
                        <RoundButton
                            tone="cover"
                            label={listenLater ? '나중에 듣기 해제' : '나중에 듣기'}
                            caption="나중에"
                            active={listenLater}
                            onClick={toggleListenLater}
                            disabled={!artistId || listenLaterBusy || listenLaterPending}
                        >
                            <Clock aria-hidden="true" />
                        </RoundButton>
                        <RoundButton tone="cover" label="동작 더 보기" caption="더 보기" aria-haspopup="dialog" menuOpen={Boolean(menuAnchor)} onClick={(event) => setMenuAnchor(event.currentTarget)}>
                            <MoreHorizontal aria-hidden="true" />
                        </RoundButton>
                    </>
                )}
            >
                <Button
                    variant="cover"
                    size="lg"
                    className={HEAD_PILL}
                    onClick={reviews.openDialog}
                    disabled={unavailable || rateLocked}
                >
                    <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                    {reviews.writeLabel}
                </Button>
                {preview !== null && (
                    <Button
                        variant="coverLine"
                        size="lg"
                        className={HEAD_PILL}
                        onClick={togglePreview}
                        disabled={preview === undefined}
                        aria-label={previewPlaying ? '대표곡 미리듣기 일시정지' : '대표곡 미리듣기'}
                    >
                        {previewPlaying ? <NowPlayingBars /> : <Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                        {previewPlaying ? '일시정지' : '미리듣기'}
                    </Button>
                )}
            </HeadActionRow>
            {unavailable && (
                <p className="mt-3 text-sm text-mb-text-2">아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.</p>
            )}
            <HeadActionError>{error}</HeadActionError>
            {menuAnchor && (
                <ActionSheet anchor={menuAnchor} title={artistName} sub="아티스트" items={moreItems} onClose={() => setMenuAnchor(null)} />
            )}
            {listDialogOpen && (
                <AddToListDialog
                    type="ARTIST"
                    itunesId={Number(artistId)}
                    target={{ title: artistName, photo }}
                    onClose={() => setListDialogOpen(false)}
                />
            )}
        </>
    )
}
