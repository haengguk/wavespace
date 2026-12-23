import { useImperativeHandle, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { Music, UserRound } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import useUnsavedGuard from '../../hooks/useUnsavedGuard'
import { logError } from '../../utils/logError'
import { isOperator } from '../../utils/userName'
import UnsavedDialog from '../content/UnsavedDialog'
import { Avatar, Button, ErrorNotice, RoundButton } from '../ui'
import { CANVAS_FIELD_CLASS } from '../ui/fieldClass'
import { dialogPointerFocusProps, markPointerFocus, pointerFocusProps } from '../ui/pointerFocus'
import MusicEmbed from './MusicEmbed'
import NoticeToggle from './NoticeToggle'
import { songPayload, songSource } from './songAttachment'
import SongAttachButton from './SongAttachButton'
import SongPicker from './SongPicker'
import { shake } from '../../utils/kick'

// 접힌 줄의 안내와, 펼친 본문 칸의 안내
export const PROMPT = '지금 무엇을 듣고 계신가요?'
export const PLACEHOLDER = '지금 듣고 있는 곡이나 이야기를 적어 보세요'
// DB 기본 문자열 칸 길이
const TITLE_MAX = 255
// 흰 바탕에 아래 선만. 입력칸 안쪽 여백 8px만큼 바깥으로 밀어 글자를 탭·피드와 같은 선에 맞춤
const ROW = 'border-b border-mb-border py-3.5'
// 제목 칸·도구줄이 높이 0에서 펼쳐짐. 움직임 줄이기 설정이면 바로
const REVEAL = 'grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--mb-ease-expressive)] motion-reduce:transition-none'

// 접힌 줄 오른쪽의 '곡 첨부' 아이콘과 검정 '글쓰기'. 아직 올릴 글이 없어 '올리기'라고 하지 않음
function Openers({ onAttach, onWrite, ...described }) {
    return (
        <span data-openers="" className="flex shrink-0 items-center gap-1">
            <RoundButton tone="plain" label="곡 첨부하고 글쓰기" tooltip="곡 첨부" onClick={onAttach} className="-my-1" {...described}>
                <Music aria-hidden="true" />
            </RoundButton>
            <Button size="sm" onClick={onWrite} className="px-4" {...described}>글쓰기</Button>
        </span>
    )
}

// 피드 맨 위의 글쓰기. 상자 없이 흰 바탕에 아래 선만 있고, 접혀 있을 때는 아바타 · 안내 문구 · '곡 첨부' · '글쓰기' 한 줄.
// 768px 미만은 접힌 줄을 두지 않고 정렬 줄의 '글쓰기'가 ref.open()으로 펼침. 취소하거나 올려서 접히면 onClosed로 알려 그 단추에 초점 복귀.
// 입력칸에 들어오면 제목 · 본문 · 도구줄('곡 첨부' | '취소' · '올리기')이 펼쳐지고, 접힌 줄의 '곡 첨부'는 펼치면서 곡 찾기 창까지 엶.
// 관리자는 도구줄의 '공지'를 켜서 바로 공지로 올림.
// 펼친 뒤의 올리기는 늘 켜 두고, 빈 칸이 있으면 보내지 않고 그 칸에서 알림(제목이 비었으면 제목 줄 흔듦). 로그인 전에는 누르면 로그인으로
export default function InlineComposer({ onPosted, onClosed, ref }) {
    const { user } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    const toast = useToast()
    const [open, setOpen] = useState(false)
    const [title, setTitle] = useState('')
    const [content, setContent] = useState('')
    const [song, setSong] = useState(null)
    const [notice, setNotice] = useState(false)
    const [pickerOpen, setPickerOpen] = useState(false)
    const [posting, setPosting] = useState(false)
    const [error, setError] = useState('')
    const [titleMissing, setTitleMissing] = useState(false)
    const [contentMissing, setContentMissing] = useState(false)
    const formRef = useRef(null)
    const titleRowRef = useRef(null)
    const titleRef = useRef(null)
    const contentRef = useRef(null)
    const dirty = title.trim() !== '' || content.trim() !== '' || song !== null
    const { pending, confirmLeave, stay } = useUnsavedGuard(dirty && !posting)

    const goLogin = () => navigate('/login', { state: { from: location } })

    // 아직 비어 있는 첫 칸부터 이어 쓰도록 초점 이동
    const focusEmptyField = () => {
        const field = title.trim() ? contentRef.current : titleRef.current
        field?.focus({ preventScroll: true })
    }

    // iOS는 누른 순간 안에서 옮긴 초점에만 키보드를 띄우므로 펼친 화면을 바로 그린 뒤 초점 이동
    const openToWrite = () => {
        if (!user) {
            goLogin()
            return
        }
        flushSync(() => setOpen(true))
        focusEmptyField()
    }
    useImperativeHandle(ref, () => ({ open: openToWrite }))

    if (!user) {
        return (
            <div className={`${ROW} hidden items-center md:flex`}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-mb-border text-mb-text-2" aria-hidden="true">
                    <UserRound className="h-5 w-5" />
                </span>
                <button
                    type="button"
                    onClick={goLogin}
                    aria-describedby="composer-login-hint"
                    className="relative ml-1 h-11 min-w-0 flex-1 truncate rounded-lg px-2 text-left text-body text-mb-text-2 hover:text-mb-text"
                >
                    {PROMPT}
                </button>
                <span id="composer-login-hint" className="sr-only">로그인하면 글을 남길 수 있습니다.</span>
                <Openers onAttach={goLogin} onWrite={goLogin} aria-describedby="composer-login-hint" />
            </div>
        )
    }

    const reset = () => {
        setTitle('')
        setContent('')
        setSong(null)
        setNotice(false)
        setError('')
        setTitleMissing(false)
        setContentMissing(false)
    }

    // 접힌 줄을 눌러 처음 펼칠 때는 제목부터 쓰도록 초점 이동. 제목 칸은 펼친 뒤에야 inert가 풀려 다음 프레임에 옮김
    // 접힌 줄의 단추는 초점만으로 펼치면 누르는 도중에 사라져 눌리지 않으므로 제외
    const handleFocus = (event) => {
        markPointerFocus(event)
        if (open || event.target.closest('[data-openers]')) return
        setOpen(true)
        if (event.target === contentRef.current && !title && !content) requestAnimationFrame(() => titleRef.current?.focus())
    }

    // 펼친 곳에서 빠져나가도 쓴 것이 없으면 접음. 곡 고르는 창으로 옮겨 간 경우는 그대로
    const handleBlur = (event) => {
        if (event.currentTarget.contains(event.relatedTarget) || pickerOpen) return
        pointerFocusProps.onBlur(event)
        if (dirty) return
        reset()
        setOpen(false)
    }

    // 접힌 면은 아바타나 여백을 눌러도 입력칸으로
    const handleClick = (event) => {
        if (!open && !event.target.closest('button, textarea')) contentRef.current?.focus()
    }

    // 펼친 면의 여백을 눌렀을 때 입력칸이 초점을 잃고 접히는 일 방지
    const keepFocus = (event) => {
        if (!event.target.closest('button, input, textarea')) event.preventDefault()
    }

    const attachFirst = () => {
        setOpen(true)
        setPickerOpen(true)
    }

    // 펼쳐 둔 도구줄에서 연 창은 브라우저가 그 단추로 초점을 되돌림. 접힌 줄에서 연 창은 돌아갈 단추가 사라진 뒤라 직접 옮김
    const closePicker = () => {
        setPickerOpen(false)
        if (!formRef.current?.contains(document.activeElement)) focusEmptyField()
    }

    const cancel = () => {
        flushSync(() => {
            reset()
            setOpen(false)
        })
        contentRef.current?.blur()
        onClosed?.()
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
                ...songPayload(song),
                ...(notice && { notice: true }),
            })
            reset()
            setOpen(false)
            contentRef.current?.blur()
            onClosed?.()
            toast(notice ? '공지를 올렸습니다.' : '글을 올렸습니다.')
            onPosted?.(response.data)
        } catch (err) {
            logError(err)
            setError(err.response?.data?.message || '글을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.')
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

    const pick = (picked) => {
        // 곡 찾기 창이 사라진 뒤에야 바깥 입력칸이 초점을 받음
        flushSync(() => {
            setSong(picked)
            setPickerOpen(false)
        })
        focusEmptyField()
    }

    const reveal = open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'

    return (
        <>
            <form
                ref={formRef}
                onSubmit={submit}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                onMouseDown={keepFocus}
                onClick={handleClick}
                {...dialogPointerFocusProps}
                className={`${ROW} ${open ? '' : 'hidden cursor-text md:block'}`}
            >
                <div className={`flex items-center ${open ? '-mx-2' : ''}`}>
                    {/* 펼치면 글 쓰는 폭을 다 쓰도록 아바타 자리를 접음 */}
                    <span className={`shrink-0 overflow-hidden transition-[width,opacity] duration-300 ease-[var(--mb-ease-expressive)] motion-reduce:transition-none ${open ? 'w-0 opacity-0' : 'w-10'}`}>
                        <Avatar name={user.username} path={user.avatarPath} operator={isOperator(user)} size={36} />
                    </span>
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
                                    autoComplete="off"
                                    aria-invalid={titleMissing || undefined}
                                    aria-describedby={titleMissing ? 'composer-title-error' : undefined}
                                    className={`${CANVAS_FIELD_CLASS} py-2 text-base font-bold ${titleMissing ? 'placeholder:!text-mb-danger' : ''}`}
                                />
                                {/* 보이는 안내는 빨간 자리 문구. 자리 문구는 낭독기마다 읽는 방식이 달라 같은 이유를 따로 알림 */}
                                {titleMissing && <p id="composer-title-error" role="alert" className="sr-only">제목을 입력해 주세요.</p>}
                                <div aria-hidden="true" className="mx-2 mt-0.5 h-px bg-mb-border" />
                            </div>
                        </div>
                        <label htmlFor="composer-content" className="sr-only">본문</label>
                        {/* 접혀 있을 때는 한 줄, 펼치면 지원 브라우저에서 글 길이만큼(화면 절반까지) 늘어남.
                            입력칸 안내 문구는 줄임표를 붙일 수 없어, 접힌 동안은 위에 겹친 한 줄 글자로 대신함 */}
                        <div className="relative">
                            {!open && !content && (
                                <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 truncate px-2 py-1.5 text-body leading-6 text-mb-text-2">{PROMPT}</span>
                            )}
                            <textarea
                                ref={contentRef}
                                id="composer-content"
                                rows={1}
                                value={content}
                                onChange={(e) => { setContent(e.target.value); setContentMissing(false) }}
                                placeholder={!open ? '' : contentMissing ? '본문을 입력해 주세요' : PLACEHOLDER}
                                aria-description={open ? undefined : PROMPT}
                                aria-invalid={contentMissing || undefined}
                                aria-describedby={contentMissing ? 'composer-content-error' : undefined}
                                className={`${CANVAS_FIELD_CLASS} ${contentMissing ? 'placeholder:!text-mb-danger' : ''} resize-none text-base leading-6 transition-[min-height] duration-300 ease-[var(--mb-ease-expressive)] motion-reduce:transition-none md:text-body md:leading-6 ${open ? 'mt-1 max-h-[50dvh] min-h-24 py-2 [field-sizing:content]' : 'h-9 overflow-hidden py-1.5'}`}
                            />
                            {contentMissing && <p id="composer-content-error" role="alert" className="sr-only">본문을 입력해 주세요.</p>}
                        </div>
                    </div>
                    {!open && <Openers onAttach={attachFirst} onWrite={openToWrite} />}
                </div>
                {song && (
                    <MusicEmbed
                        source={songSource(song)}
                        onRemove={() => { setSong(null); contentRef.current?.focus({ preventScroll: true }) }}
                        className="mt-2"
                    />
                )}
                <div className={`${REVEAL} ${reveal}`} inert={!open}>
                    <div className="min-h-0 overflow-hidden">
                        <ErrorNotice className="mt-3">{error}</ErrorNotice>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 py-1">
                            <div className="flex items-center gap-1.5">
                                <SongAttachButton song={song} onClick={() => setPickerOpen(true)} />
                                {isOperator(user) && <NoticeToggle on={notice} onChange={setNotice} disabled={posting} />}
                            </div>
                            <div className="ml-auto flex items-center gap-1.5">
                                <Button variant="ghost" size="sm" onClick={cancel} disabled={posting}>취소</Button>
                                {/* Safari는 누른 단추에 초점을 주지 않아, 빈 작성칸이 빠져나간 것으로 보고 접히면서 누름이 사라지는 일 방지 */}
                                <Button type="submit" size="sm" loading={posting} onMouseDown={(event) => event.preventDefault()} className="px-4">
                                    {posting ? '올리는 중' : notice ? '공지 올리기' : '올리기'}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </form>
            {pickerOpen && <SongPicker song={song} onPick={pick} onClose={closePicker} />}
            {pending && <UnsavedDialog onStay={stay} onLeave={confirmLeave} />}
        </>
    )
}
