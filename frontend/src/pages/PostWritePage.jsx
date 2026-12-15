import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Music, X } from 'lucide-react'
import api from '../api/axios'
import AttachedSongCard from '../components/board/AttachedSongCard'
import UnsavedDialog from '../components/content/UnsavedDialog'
import PickDialog from '../components/profile/PickDialog'
import { useToast } from '../context/toastState'
import { BackButton, Button, ErrorNotice, SubmitButton, Tooltip } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery from '../hooks/useMediaQuery'
import useUnsavedGuard from '../hooks/useUnsavedGuard'
import { kick } from '../utils/kick'
import { logError } from '../utils/logError'
import { MOD_KEY } from '../utils/platform'

// DB 기본 문자열 칸 길이
const TITLE_MAX = 255
// 등록됨 표시를 잠깐 보여 준 뒤 이동
const DONE_HOLD_MS = 500
const SONG_ONLY = ['SONG']

// 곡 상세에서 넘어온 iTunes 곡과 검색 대화상자의 결과를 같은 첨부 형식으로 맞춤
function fromTrack(track) {
    if (!track?.trackId) return null
    return {
        itunesTrackId: String(track.trackId),
        title: track.trackName,
        artist: track.artistName,
        imageUrl: track.artworkUrl100,
        previewUrl: track.previewUrl,
    }
}

function fromPicked(item) {
    const raw = item.raw ?? {}
    return {
        itunesTrackId: item.itunesId,
        title: item.title,
        artist: item.artist,
        imageUrl: item.cover,
        previewUrl: raw.previewUrl,
    }
}

export default function PostWritePage() {
    useDocumentTitle('글쓰기')
    const toast = useToast()
    const location = useLocation()
    const low = useMediaQuery('(max-height: 500px)')

    const [title, setTitle] = useState('')
    const [content, setContent] = useState('')
    const [song, setSong] = useState(() => fromTrack(location.state?.song))
    // 새로 고른 곡만 내려앉는 움직임. 곡 상세에서 미리 붙여 온 곡은 처음부터 제자리
    const [songKey, setSongKey] = useState(0)
    const [pickerOpen, setPickerOpen] = useState(false)
    const [status, setStatus] = useState('idle')
    const [submitError, setSubmitError] = useState('')
    // 등록을 한 번 시도한 뒤에만 빠진 항목 안내
    const [attempted, setAttempted] = useState(false)

    const formRef = useRef(null)
    const titleRef = useRef(null)
    const contentRef = useRef(null)
    const attachRef = useRef(null)
    const pickerByPointerRef = useRef(false)
    const holdTimerRef = useRef(null)
    useEffect(() => () => clearTimeout(holdTimerRef.current), [])

    const dirty = status === 'idle' && (title.trim() !== '' || content.trim() !== '')
    const { pending, confirmLeave, stay, leave } = useUnsavedGuard(dirty)

    // 제목·본문 칸은 내용만큼 늘어나 칸 안에서 스크롤이 생기지 않음. 제목도 글 상세처럼 여러 줄로 줄바꿈
    useLayoutEffect(() => {
        [titleRef.current, contentRef.current].forEach((field) => {
            if (!field) return
            field.style.height = 'auto'
            field.style.height = `${field.scrollHeight}px`
        })
    }, [title, content, low])

    const errors = {
        title: !title.trim() ? '제목을 입력해 주세요.' : '',
        content: !content.trim() ? '본문을 입력해 주세요.' : '',
    }

    // 마우스로 연 창을 Esc로 닫으면 브라우저가 키보드 포커스 고리를 단추에 다시 그림.
    // 마우스 사용자에겐 굵은 테두리로만 보여 고리 없이 포커스만 되돌림. 키보드로 연 경우는 고리 유지
    const openPicker = (event) => {
        pickerByPointerRef.current = event.detail > 0
        setPickerOpen(true)
    }

    const closePicker = () => {
        setPickerOpen(false)
        const button = attachRef.current
        if (pickerByPointerRef.current && button && document.activeElement === button) {
            button.blur()
            button.focus({ focusVisible: false })
        }
    }

    const handlePick = (item) => {
        setSong(fromPicked(item))
        setSongKey((key) => key + 1)
        setPickerOpen(false)
        contentRef.current?.focus({ preventScroll: true })
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (status !== 'idle') return
        if (errors.title || errors.content) {
            setAttempted(true)
            const target = errors.title ? titleRef : contentRef
            target.current?.focus()
            kick(target.current)
            return
        }
        setStatus('loading')
        setSubmitError('')

        try {
            const payload = {
                title: title.trim(),
                content: content.trim(),
                ...(song && {
                    itunesTrackId: Number(song.itunesTrackId),
                    songTitle: song.title,
                    songArtist: song.artist,
                    songImageUrl: song.imageUrl,
                    previewUrl: song.previewUrl,
                }),
            }
            const response = await api.post('/api/board', payload)
            setStatus('done')
            holdTimerRef.current = setTimeout(() => {
                toast('글을 등록했습니다.')
                leave(response.data?.id ? `/board/${response.data.id}` : '/community')
            }, DONE_HOLD_MS)
        } catch (error) {
            logError(error)
            setSubmitError(error.response?.data?.message || '글을 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setStatus('idle')
        }
    }

    const handleKeyDown = (event) => {
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return
        event.preventDefault()
        formRef.current?.requestSubmit()
    }

    // 쓰는 영역의 빈 곳을 눌러도 본문에 이어 쓰도록 초점 이동
    const focusBody = (event) => {
        if (event.target === event.currentTarget) contentRef.current?.focus()
    }

    // 제목은 한 문단이라 Enter는 줄바꿈 대신 본문으로
    const handleTitleKeyDown = (event) => {
        if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
        event.preventDefault()
        contentRef.current?.focus()
    }

    // 대화상자는 폼 밖에 두어 검색칸의 Enter가 글 등록으로 이어지지 않음
    return (
        <>
            {/* 도구줄이 화면 아래에 붙도록 상단 막대·재생 막대를 뺀 높이를 채움 */}
            <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate className="flex min-h-[calc(100dvh-4rem-var(--mb-player-h))] flex-col">
                {/* data-scroll-inset: 초점이 고정 막대 밑에 가려지지 않도록 그 높이만큼 스크롤 여백 추가(index.css) */}
                <div data-scroll-inset="write-bar" className="sticky top-16 z-30 border-b border-mb-border bg-mb-surface">
                    <div className="mx-auto grid h-14 max-w-[760px] grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 md:px-6">
                        <BackButton to="/community" label="커뮤니티" className="justify-self-start" />
                        <h1 className="text-lead font-semibold text-mb-text">새 글</h1>
                        <SubmitButton
                            status={status}
                            label="등록"
                            loadingLabel="등록 중"
                            doneLabel="등록됨"
                            aria-keyshortcuts="Control+Enter Meta+Enter"
                            size="sm"
                            className="justify-self-end px-4 !text-sm"
                        />
                    </div>
                </div>

                {/* 종이 없이 흰 바탕에 바로 씀. 글 상세와 같은 열 폭·글자 크기라 쓰는 모습이 올라갈 모습과 같음 */}
                <div className="mx-auto flex w-full max-w-[760px] flex-1 cursor-text flex-col px-5 pb-10 pt-8 md:px-6 md:pt-12 [@media(max-height:500px)]:pb-4 [@media(max-height:500px)]:pt-4" onClick={focusBody}>
                    {song && (
                        <AttachedSongCard
                            key={songKey}
                            title={song.title}
                            artist={song.artist}
                            imageUrl={song.imageUrl?.replace('100x100', '200x200')}
                            className={`mb-8 cursor-default ${songKey > 0 ? 'mb-attach-in' : ''}`}
                            action={(
                                <Tooltip label="빼기">
                                    <button
                                        type="button"
                                        onClick={() => setSong(null)}
                                        aria-label={`첨부한 곡 ${song.title} 빼기`}
                                        className="relative flex h-8 w-8 items-center justify-center rounded-full text-mb-text-2 transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"
                                    >
                                        <X className="h-[18px] w-[18px]" aria-hidden="true" />
                                    </button>
                                </Tooltip>
                            )}
                        />
                    )}

                    <label htmlFor="post-title" className="sr-only">제목</label>
                    <textarea
                        id="post-title"
                        ref={titleRef}
                        rows={1}
                        value={title}
                        maxLength={TITLE_MAX}
                        onChange={(event) => setTitle(event.target.value.replace(/\n/g, ' '))}
                        onKeyDown={handleTitleKeyDown}
                        aria-invalid={attempted && Boolean(errors.title)}
                        aria-describedby={attempted && errors.title ? 'post-title-error' : undefined}
                        autoComplete="off"
                        placeholder="제목"
                        className="w-full resize-none overflow-hidden bg-transparent text-headline font-bold leading-tight tracking-[-0.03em] text-mb-text placeholder:text-mb-text-2 focus:outline-none md:text-display-md"
                    />
                    {attempted && <ErrorNotice id="post-title-error" className="mt-2">{errors.title}</ErrorNotice>}

                    <label htmlFor="post-content" className="sr-only">본문</label>
                    {/* 본문 칸은 최소 높이가 커서 오류를 입력 위치 바로 위에 둠 */}
                    {attempted && <ErrorNotice id="post-content-error" className="mt-4">{errors.content}</ErrorNotice>}
                    <textarea
                        id="post-content"
                        ref={contentRef}
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        aria-invalid={attempted && Boolean(errors.content)}
                        aria-describedby={attempted && errors.content ? 'post-content-error' : undefined}
                        rows={low ? 4 : 8}
                        placeholder={song ? '이 곡에 대한 이야기를 자유롭게 적어 보세요.' : '요즘 듣는 음악, 추천하고 싶은 앨범을 자유롭게 적어 보세요.'}
                        className="mt-4 min-h-[200px] [@media(max-height:500px)]:min-h-[120px] w-full resize-none overflow-hidden bg-transparent text-lead leading-[1.75] text-mb-text placeholder:text-mb-text-2 focus:outline-none"
                    />
                    <ErrorNotice className="mt-4">{submitError}</ErrorNotice>
                </div>

                {/* 확대하거나 가로로 든 낮은 화면(높이 500px 이하)에서는 쓰는 자리를 남기려고 고정을 풀고 본문 끝에 둠. 스크롤 여백 표시도 함께 빼고,
                    빈 글에서는 첫 화면 안에 보이도록 본문 칸을 네 줄로 줄임 */}
                <div data-scroll-inset={low ? undefined : 'write-tools'} className="sticky bottom-[var(--mb-player-h)] z-20 border-t border-mb-border bg-mb-surface py-2 [@media(max-height:500px)]:static">
                    <div className="mx-auto flex max-w-[760px] items-center justify-between gap-3 px-3 md:px-6">
                        <Button ref={attachRef} variant="secondary" onClick={openPicker} aria-haspopup="dialog">
                            <Music className="h-4 w-4" aria-hidden="true" />
                            {song ? '곡 바꾸기' : '곡 첨부'}
                        </Button>
                        <p className="hidden items-center gap-1 text-sm text-mb-text-2 sm:flex">
                            <kbd className="mb-kbd">{MOD_KEY}</kbd>
                            <kbd className="mb-kbd">Enter</kbd>
                            <span className="ml-1">등록</span>
                        </p>
                    </div>
                </div>
            </form>

            {pickerOpen && (
                <PickDialog
                    title="첨부할 곡 찾기"
                    hint="이야기할 곡의 제목이나 아티스트를 입력하세요"
                    placeholder="곡 제목 또는 아티스트"
                    types={SONG_ONLY}
                    takenKeys={new Set(song ? [`SONG:${song.itunesTrackId}`] : [])}
                    takenLabel="첨부됨"
                    onPick={handlePick}
                    onClose={closePicker}
                />
            )}
            {pending && (
                <UnsavedDialog
                    title="쓰던 글을 두고 나가시겠습니까?"
                    description="아직 등록하지 않은 글입니다. 지금 나가면 쓴 내용이 사라집니다."
                    leaveLabel="나가기"
                    stayLabel="계속 쓰기"
                    onStay={stay}
                    onLeave={confirmLeave}
                />
            )}
        </>
    )
}
