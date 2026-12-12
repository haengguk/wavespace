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
import { titleFor } from './postTitle'

export const PLACEHOLDER = '요즘 반복해서 듣는 곡이나 음악 이야기를 남겨보세요...'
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
// 입력칸에 들어오면 제목(선택) · 본문 · 도구줄('곡 첨부' | '취소' · '게시')이 펼쳐짐. 로그인 전에는 누르면 로그인으로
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
    }

    // 펼친 곳에서 빠져나가도 쓴 것이 없으면 접음. 곡 고르는 창으로 옮겨 간 경우는 그대로
    const handleBlur = (event) => {
        if (event.currentTarget.contains(event.relatedTarget) || pickerOpen || dirty) return
        setOpen(false)
    }

    const cancel = () => {
        reset()
        setOpen(false)
        contentRef.current?.blur()
    }

    const submit = async (event) => {
        event.preventDefault()
        if (!content.trim() || posting) return
        setPosting(true)
        setError('')
        try {
            const response = await api.post('/api/board', {
                title: titleFor(title, content),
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
            <form onSubmit={submit} onFocus={() => setOpen(true)} onBlur={handleBlur} onKeyDown={handleKeyDown} className={ROW}>
                <div className="flex gap-3">
                    <Avatar name={user.username} path={user.avatarPath} size={40} />
                    <div className="min-w-0 flex-1">
                        <div className={`${REVEAL} ${reveal}`} inert={!open}>
                            <div className="min-h-0 overflow-hidden">
                                <label htmlFor="composer-title" className="sr-only">제목(선택)</label>
                                <input
                                    id="composer-title"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    maxLength={TITLE_MAX}
                                    placeholder="제목 (선택)"
                                    className={`${FIELD} py-2 font-bold md:text-base`}
                                />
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
                                    onChange={(e) => setContent(e.target.value)}
                                    placeholder={open ? PLACEHOLDER : ''}
                                    aria-description={open ? undefined : PLACEHOLDER}
                                    className={`${FIELD} resize-none py-2 leading-6 transition-[min-height] duration-300 ease-[var(--mb-ease-expressive)] motion-reduce:transition-none ${open ? 'max-h-[50dvh] min-h-24 [field-sizing:content]' : 'min-h-10 overflow-hidden'}`}
                                />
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
                                        <Button type="submit" size="sm" loading={posting} disabled={!content.trim()} className="px-4">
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
