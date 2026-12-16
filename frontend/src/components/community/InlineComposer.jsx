import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Music, UserRound } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import useUnsavedGuard from '../../hooks/useUnsavedGuard'
import { logError } from '../../utils/logError'
import UnsavedDialog from '../content/UnsavedDialog'
import PickDialog from '../profile/PickDialog'
import { Avatar, Button, ErrorNotice } from '../ui'
import MusicEmbed from './MusicEmbed'
import { shake } from '../../utils/kick'

export const PLACEHOLDER = '요즘 반복해서 듣는 곡이나 음악 이야기를 남겨 보세요…'
const SONG_ONLY = ['SONG']
// DB 기본 문자열 칸 길이
const TITLE_MAX = 255
const ROW = 'border-b border-mb-border px-5 py-4 lg:px-6'
// 768px 미만 16px은 iOS Safari 확대 방지
const FIELD = 'block w-full border-0 bg-transparent p-0 text-base text-mb-text placeholder:text-mb-text-2 focus:outline-none md:text-body'
// 제목 칸·도구줄이 높이 0에서 펼쳐짐. 움직임 줄이기 설정이면 바로
const REVEAL = 'grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--mb-ease-expressive)] motion-reduce:transition-none'

function fromPicked(item) {
    return {
        itunesTrackId: item.itunesId,
        title: item.title,
        artist: item.artist,
        imageUrl: item.cover,
        previewUrl: item.raw?.previewUrl,
    }
}

// 피드 맨 위의 글쓰기. 접혀 있을 때는 아바타 · 안내 문구 · 비활성 '게시' 한 줄이고,
// 입력칸에 들어오면 제목 · 본문 · 도구줄('곡 첨부' | '취소' · '게시')이 펼쳐짐. 펼친 뒤의 게시는 늘 켜 두고, 빈 칸이 있으면 보내지 않고 그 칸에서 알림(제목이 비었으면 제목 줄 흔듦). 로그인 전에는 누르면 로그인으로
export default function InlineComposer({ onPosted }) {
    const { user } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    const toast = useToast()
    const [open, setOpen] = useState(false)
    const [title, setTitle] = useState('')
    const [content, setContent] = useState('')
    const [song, setSong] = useState(null)
    const [pickerOpen, setPickerOpen] = useState(false)
    const [posting, setPosting] = useState(false)
    const [error, setError] = useState('')
    const [titleMissing, setTitleMissing] = useState(false)
    const [contentMissing, setContentMissing] = useState(false)
    const titleRowRef = useRef(null)
    const titleRef = useRef(null)
    const contentRef = useRef(null)
    const dirty = title.trim() !== '' || content.trim() !== '' || song !== null
    const { pending, confirmLeave, stay } = useUnsavedGuard(dirty && !posting)

    if (!user) {
        return (
            <div className={`${ROW} flex items-center gap-3`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text-2" aria-hidden="true">
                    <UserRound className="h-5 w-5" />
                </span>
                <button
                    type="button"
                    onClick={() => navigate('/login', { state: { from: location } })}
                    aria-describedby="composer-login-hint"
                    className="h-10 min-w-0 flex-1 truncate rounded-lg text-left text-base text-mb-text-2 hover:text-mb-text md:text-body"
                >
                    {PLACEHOLDER}
                </button>
                <span id="composer-login-hint" className="sr-only">로그인하면 글을 남길 수 있습니다.</span>
                <Button size="sm" disabled aria-hidden="true" tabIndex={-1}>게시</Button>
            </div>
        )
    }

    const reset = () => {
        setTitle('')
        setContent('')
        setSong(null)
        setError('')
        setTitleMissing(false)
        setContentMissing(false)
    }

    // 접힌 줄을 눌러 처음 펼칠 때는 제목부터 쓰도록 초점 이동. 제목 칸은 펼친 뒤에야 inert가 풀려 다음 프레임에 옮김
    const handleFocus = (event) => {
        if (open) return
        setOpen(true)
        if (event.target === contentRef.current && !title && !content) requestAnimationFrame(() => titleRef.current?.focus())
    }

    // 펼친 곳에서 빠져나가도 쓴 것이 없으면 접음. 곡 고르는 창으로 옮겨 간 경우는 그대로
    const handleBlur = (event) => {
        if (event.currentTarget.contains(event.relatedTarget) || pickerOpen || dirty) return
        reset()
        setOpen(false)
    }

    const cancel = () => {
        reset()
        setOpen(false)
        contentRef.current?.blur()
    }

    const submit = async (event) => {
        event.preventDefault()
        if (posting) return
        const noTitle = !title.trim()
        const noContent = !content.trim()
        if (noTitle || noContent) {
            // 공백만 남아 있으면 빨간 자리 문구가 가려지므로 함께 비움
            if (noTitle) setTitle('')
            if (noContent) setContent('')
            setTitleMissing(noTitle)
            setContentMissing(noContent)
            if (noTitle) {
                titleRef.current?.focus()
                // 제목 칸은 넘친 부분을 자르는 상자 안이라 칸 대신 줄째 흔듦
                shake(titleRowRef.current)
            } else {
                contentRef.current?.focus()
            }
            return
        }
        setPosting(true)
        setError('')
        try {
            const response = await api.post('/api/board', {
                title: title.trim(),
                content: content.trim(),
                ...(song && {
                    itunesTrackId: Number(song.itunesTrackId),
                    songTitle: song.title,
                    songArtist: song.artist,
                    songImageUrl: song.imageUrl,
                    previewUrl: song.previewUrl,
                }),
            })
            reset()
            setOpen(false)
            contentRef.current?.blur()
            toast('글을 게시했습니다.')
            onPosted?.(response.data)
        } catch (err) {
            logError(err)
            setError(err.response?.data?.message || '글을 게시하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setPosting(false)
        }
    }

    const handleKeyDown = (event) => {
        if (event.nativeEvent.isComposing) return
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.requestSubmit()
        } else if (event.key === 'Enter' && event.target === titleRef.current && !content.trim()) {
            // 본문을 쓰기 전의 Enter는 게시 시도로 보지 않고 본문으로 이동
            event.preventDefault()
            contentRef.current?.focus()
        } else if (event.key === 'Escape' && !dirty) {
            cancel()
        }
    }

    const pick = (item) => {
        setSong(fromPicked(item))
        setPickerOpen(false)
        contentRef.current?.focus({ preventScroll: true })
    }

    const reveal = open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'

    return (
        <>
            <form onSubmit={submit} onFocus={handleFocus} onBlur={handleBlur} onKeyDown={handleKeyDown} className={ROW}>
                <div className="flex gap-3">
                    <Avatar name={user.username} path={user.avatarPath} size={40} />
                    <div className="min-w-0 flex-1">
                        <div ref={titleRowRef} className={`${REVEAL} ${reveal}`} inert={!open}>
                            <div className="min-h-0 overflow-hidden">
                                <label htmlFor="composer-title" className="sr-only">제목</label>
                                <input
                                    ref={titleRef}
                                    id="composer-title"
                                    value={title}
                                    onChange={(e) => { setTitle(e.target.value); setTitleMissing(false) }}
                                    maxLength={TITLE_MAX}
                                    placeholder={titleMissing ? '제목을 입력해 주세요' : '제목'}
                                    aria-invalid={titleMissing || undefined}
                                    aria-describedby={titleMissing ? 'composer-title-error' : undefined}
                                    className={`${FIELD} py-2 font-bold md:text-base ${titleMissing ? 'placeholder:!text-mb-danger' : ''}`}
                                />
                                {/* 보이는 안내는 빨간 자리 문구. 자리 문구는 낭독기마다 읽는 방식이 달라 같은 이유를 따로 알림 */}
                                {titleMissing && <p id="composer-title-error" role="alert" className="sr-only">제목을 입력해 주세요.</p>}
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <label htmlFor="composer-content" className="sr-only">본문</label>
                            {/* 접혀 있을 때는 한 줄, 펼치면 지원 브라우저에서 글 길이만큼(화면 절반까지) 늘어남.
                                입력칸 안내 문구는 줄임표를 붙일 수 없어, 접힌 동안은 위에 겹친 한 줄 글자로 대신함 */}
                            <div className="relative min-w-0 flex-1">
                                {!open && !content && (
                                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 truncate py-2 text-base leading-6 text-mb-text-2 md:text-body">{PLACEHOLDER}</span>
                                )}
                                <textarea
                                    ref={contentRef}
                                    id="composer-content"
                                    rows={1}
                                    value={content}
                                    onChange={(e) => { setContent(e.target.value); setContentMissing(false) }}
                                    placeholder={!open ? '' : contentMissing ? '본문을 입력해 주세요' : PLACEHOLDER}
                                    aria-description={open ? undefined : PLACEHOLDER}
                                    aria-invalid={contentMissing || undefined}
                                    aria-describedby={contentMissing ? 'composer-content-error' : undefined}
                                    className={`${FIELD} ${contentMissing ? 'placeholder:!text-mb-danger' : ''} resize-none py-2 leading-6 transition-[min-height] duration-300 ease-[var(--mb-ease-expressive)] motion-reduce:transition-none ${open ? 'max-h-[50dvh] min-h-24 [field-sizing:content]' : 'min-h-10 overflow-hidden'}`}
                                />
                                {contentMissing && <p id="composer-content-error" role="alert" className="sr-only">본문을 입력해 주세요.</p>}
                            </div>
                            {!open && <Button size="sm" disabled aria-hidden="true" tabIndex={-1} className="mt-0.5">게시</Button>}
                        </div>
                        {song && (
                            <MusicEmbed
                                source={{ songTitle: song.title, songArtist: song.artist, songImageUrl: song.imageUrl, songItunesTrackId: song.itunesTrackId }}
                                onRemove={() => { setSong(null); contentRef.current?.focus({ preventScroll: true }) }}
                                className="mt-3"
                            />
                        )}
                        <div className={`${REVEAL} ${reveal}`} inert={!open}>
                            <div className="min-h-0 overflow-hidden">
                                <ErrorNotice className="mt-3">{error}</ErrorNotice>
                                <div className="mt-3 flex items-center justify-between gap-2">
                                    <Button variant="ghost" size="sm" onClick={() => setPickerOpen(true)} aria-haspopup="dialog" className="-ml-3">
                                        <Music className="h-4 w-4" aria-hidden="true" />
                                        {song ? '곡 바꾸기' : '곡 첨부'}
                                    </Button>
                                    <div className="flex items-center gap-1.5">
                                        <Button variant="ghost" size="sm" onClick={cancel} disabled={posting}>취소</Button>
                                        {/* Safari는 누른 단추에 초점을 주지 않아, 빈 작성칸이 빠져나간 것으로 보고 접히면서 누름이 사라지는 일 방지 */}
                                        <Button type="submit" size="sm" loading={posting} onMouseDown={(event) => event.preventDefault()} className="px-4">
                                            {posting ? '게시 중' : '게시'}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </div>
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
                    onPick={pick}
                    onClose={() => setPickerOpen(false)}
                />
            )}
            {pending && <UnsavedDialog onStay={stay} onLeave={confirmLeave} />}
        </>
    )
}
