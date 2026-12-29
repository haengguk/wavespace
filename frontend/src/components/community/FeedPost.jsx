import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { NOTICE_FAILED, NOTICE_UP, changeNotice } from '../../api/notices'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { useCardLink } from '../../hooks/useCardLink'
import useLikeToggle from '../../hooks/useLikeToggle'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { firstVideo } from '../../utils/links'
import { closeRow } from '../../utils/listMotion'
import { logError } from '../../utils/logError'
import { authorName } from '../../utils/userName'
import { contentMenuItems } from '../content/contentMenu'
import { DeleteConfirm } from '../content/OwnerActions'
import ReactionRow from '../content/ReactionRow'
import HideDialog from '../content/HideDialog'
import ReportDialog from '../content/ReportDialog'
import SongVideo from '../song/SongVideo'
import { Avatar, Button, ErrorNotice, ExpandableComment, OperatorBadge, OverflowMenu, Skeleton, UserLink } from '../ui'
import { CANVAS_FIELD_CLASS } from '../ui/fieldClass'
import { openedPointerFocusProps } from '../ui/pointerFocus'
import MusicEmbed from './MusicEmbed'
import { songChange, songFromPost, songSource } from './songAttachment'
import SongAttachButton from './SongAttachButton'
import SongPicker from './SongPicker'
import { shake } from '../../utils/kick'

const HOT_POST_SCORE = 10

function EditForm({ post, onSaved, onCancel }) {
    const [title, setTitle] = useState(post.title || '')
    const [content, setContent] = useState(post.content || '')
    const [attached] = useState(() => songFromPost(post))
    const [song, setSong] = useState(attached)
    const [pickerOpen, setPickerOpen] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [titleMissing, setTitleMissing] = useState(false)
    const titleRef = useRef(null)
    const contentRef = useRef(null)
    const [pointerFocus] = useState(openedPointerFocusProps)

    const save = async (event) => {
        event.preventDefault()
        if (!content.trim() || saving) return
        if (!title.trim()) {
            setTitleMissing(true)
            titleRef.current?.focus()
            shake(titleRef.current)
            return
        }
        setSaving(true)
        setError('')
        try {
            const response = await api.put(`/api/board/${post.id}`, { title: title.trim(), content: content.trim(), ...songChange(attached, song) })
            onSaved(response.data)
        } catch (err) {
            logError(err)
            setError(err.response?.data?.message || '글을 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setSaving(false)
        }
    }

    const pick = (picked) => {
        // 곡 찾기 창이 사라진 뒤에야 바깥 입력칸이 초점을 받음
        flushSync(() => {
            setSong(picked)
            setPickerOpen(false)
        })
        contentRef.current?.focus({ preventScroll: true })
    }

    return (
        <>
            <form onSubmit={save} {...pointerFocus} className="-mx-2 mt-1">
                <label htmlFor={`edit-title-${post.id}`} className="sr-only">제목</label>
                <input
                    ref={titleRef}
                    id={`edit-title-${post.id}`}
                    value={title}
                    onChange={(e) => { setTitle(e.target.value); setTitleMissing(false) }}
                    maxLength={255}
                    placeholder={titleMissing ? '제목을 입력해 주세요' : '제목'}
                    aria-invalid={titleMissing || undefined}
                    aria-describedby={titleMissing ? `edit-title-error-${post.id}` : undefined}
                    className={`${CANVAS_FIELD_CLASS} py-2 text-base font-bold ${titleMissing ? 'placeholder:!text-mb-danger' : ''}`}
                />
                {titleMissing && <p id={`edit-title-error-${post.id}`} role="alert" className="sr-only">제목을 입력해 주세요.</p>}
                <div aria-hidden="true" className="mx-2 h-px bg-mb-border" />
                <label htmlFor={`edit-content-${post.id}`} className="sr-only">본문</label>
                <textarea
                    ref={contentRef}
                    id={`edit-content-${post.id}`}
                    autoFocus
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className={`${CANVAS_FIELD_CLASS} mt-1 max-h-[50dvh] min-h-24 resize-none py-2 text-base leading-[1.65] [field-sizing:content] md:text-body`}
                />
                {song && (
                    <MusicEmbed
                        source={songSource(song)}
                        onRemove={() => { setSong(null); contentRef.current?.focus({ preventScroll: true }) }}
                        className="mx-2 mt-2"
                    />
                )}
                <ErrorNotice className="mx-2 mt-2">{error}</ErrorNotice>
                <div className="mt-3 flex items-center justify-between gap-2 px-2 pb-1.5">
                    <SongAttachButton song={song} onClick={() => setPickerOpen(true)} />
                    <div className="flex items-center gap-1.5">
                        <Button variant="ghost" size="sm" onClick={onCancel} disabled={saving}>취소</Button>
                        <Button type="submit" size="sm" loading={saving} disabled={!content.trim()} className="px-4">{saving ? '저장 중' : '저장'}</Button>
                    </div>
                </div>
            </form>
            {pickerOpen && <SongPicker song={song} onPick={pick} onClose={() => setPickerOpen(false)} />}
        </>
    )
}

// 피드 한 글. 왼쪽 아바타 열(댓글이 있으면 아래로 얇은 선) | 작성자 줄 → 제목 → 본문 세 줄 → 본문에 적힌 첫 YouTube 영상 → 첨부 곡 → 반응.
// 제목과 본문은 같은 크기로 붙여 대화처럼 읽힘.
// 빈 곳을 누르면 글 상세, 안쪽 링크·단추는 각자 동작. 수정은 그 자리에서.
// 공지로 올리면 맨 위 공지로 옮겨 가므로 피드에서 접는 일은 목록이 맡음(onNoticed)
export default function FeedPost({ post, now, onUpdated, onRemoved, onNoticed }) {
    const { user } = useAuth()
    const toast = useToast()
    const postUrl = `/board/${post.id}`
    const openPost = useCardLink(postUrl)
    const [like, toggleLike] = useLikeToggle(`/api/board/${post.id}/like`, post)
    const [editing, setEditing] = useState(false)
    const [confirming, setConfirming] = useState(false)
    const [reporting, setReporting] = useState(false)
    const [hiding, setHiding] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const rowRef = useRef(null)
    const menuButtonRef = useRef(null)
    const wasEditingRef = useRef(false)
    const author = authorName(post.username)
    const relative = formatRelativeTime(post.createdAt, now)
    const isOwner = Boolean(user?.username) && user.username === post.username
    const isHot = (post.likeCount || 0) + (post.commentCount || 0) >= HOT_POST_SCORE
    const video = firstVideo(post.content)
    const putUpNotice = async () => {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            await changeNotice(post.id, true)
            toast(NOTICE_UP)
            onNoticed(post.id)
        } catch (err) {
            logError(err)
            setError(err.response?.data?.message || NOTICE_FAILED)
            setBusy(false)
        }
    }

    const menuItems = editing ? [] : contentMenuItems({
        user,
        isOwner,
        onEdit: () => { setConfirming(false); setEditing(true) },
        onNotice: putUpNotice,
        onDelete: () => setConfirming(true),
        onReport: () => setReporting(true),
        onHide: () => setHiding(true),
    })

    // 수정을 마치거나 취소해 누른 단추가 사라지면 초점을 ··· 단추로 복귀
    useEffect(() => {
        const active = document.activeElement
        if (wasEditingRef.current && !editing && (!active || active === document.body)) menuButtonRef.current?.focus()
        wasEditingRef.current = editing
    }, [editing])

    // 삭제와 관리자 숨기기 뒤의 공통 정리
    const removeRow = async () => {
        await closeRow(rowRef.current)
        onRemoved(post.id)
    }

    const remove = async () => {
        setBusy(true)
        setError('')
        try {
            await api.delete(`/api/board/${post.id}`)
            toast('글을 삭제했습니다.')
            await removeRow()
        } catch (err) {
            logError(err)
            setError(err.response?.data?.message || '글을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusy(false)
            setConfirming(false)
        }
    }

    const finishEdit = (updated) => {
        setEditing(false)
        if (updated) {
            onUpdated(updated)
            toast('글을 수정했습니다.')
        }
    }

    return (
        <li ref={rowRef} data-row={post.id}>
            <article onClick={editing ? undefined : openPost} className={`flex gap-3 px-5 pb-2.5 pt-4 md:px-0 ${editing ? '' : 'cursor-pointer'}`}>
                <div className="flex shrink-0 flex-col items-center pb-1.5">
                    <UserLink decorative userId={post.userId} username={post.username} className="rounded-full">
                        <Avatar name={author} path={post.avatarPath} operator={post.operator} size={36} />
                    </UserLink>
                    {post.commentCount > 0 && <span aria-hidden="true" className="mt-2 w-[1.5px] flex-1 rounded-full bg-mb-border" />}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex h-5 items-center gap-2">
                        <p className="flex min-w-0 flex-1 items-center gap-x-1.5 text-sm text-mb-text-2">
                            <span className="mb-hit-box min-w-0 truncate">
                                <UserLink userId={post.userId} username={post.username} className="mb-hit font-bold text-mb-text hover:underline">
                                    {author}
                                </UserLink>
                            </span>
                            {post.operator && <OperatorBadge />}
                            <span aria-hidden="true">·</span>
                            {/* 제목이 없는 글도 있어 시간이 글로 가는 링크. 보이는 시간을 이름 앞에 두어 화면 읽기와 맞춤 */}
                            <Link to={postUrl} aria-label={`${relative}, ${post.title} 글 보기`} className="mb-hit shrink-0 rounded hover:text-mb-text hover:underline">
                                <time dateTime={post.createdAt} title={formatDateTime(post.createdAt)}>{relative}</time>
                            </Link>
                            {isHot && (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <span className="shrink-0 font-semibold text-mb-text">인기<span className="sr-only"> 글</span></span>
                                </>
                            )}
                        </p>
                        {/* 같은 글에 본문의 '더 보기'가 있어 이름으로 구별 */}
                        <OverflowMenu label="게시글 메뉴" items={menuItems} buttonRef={menuButtonRef} className="-my-3 -mr-3" />
                    </div>

                    {editing ? (
                        <EditForm post={post} onSaved={finishEdit} onCancel={() => finishEdit(null)} />
                    ) : (
                        <>
                            {post.title && (
                                <h2 className="mt-0.5 text-body font-bold leading-[1.45] tracking-[-0.015em] text-mb-text [overflow-wrap:anywhere]">{post.title}</h2>
                            )}
                            {/* 접힌 세 줄에서만 문단 사이 빈 줄을 줄이고, 펼치면 쓴 그대로 */}
                            {post.content && (
                                <ExpandableComment
                                    text={post.content}
                                    excerpt={post.content.replace(/\n\s*\n/g, '\n')}
                                    lines={3}
                                    linkify
                                    className="mt-0.5 whitespace-pre-wrap text-body leading-[1.55] text-mb-text [overflow-wrap:anywhere]"
                                />
                            )}
                            {video && <SongVideo key={video.id} videoId={video.id} start={video.start} title={post.title} className="mt-2.5 max-w-[390px] !rounded-[12px]" />}
                            {post.songTitle && <MusicEmbed source={post} className="mt-2.5" />}

                            <ReactionRow
                                url={postUrl}
                                likeCount={like.likeCount}
                                liked={like.liked}
                                commentCount={post.commentCount}
                                onToggleLike={toggleLike}
                                className="mt-1.5"
                            />
                            {confirming && (
                                <DeleteConfirm
                                    itemLabel="게시글"
                                    loading={busy}
                                    onConfirm={remove}
                                    onCancel={() => setConfirming(false)}
                                    returnFocusRef={menuButtonRef}
                                    className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1"
                                />
                            )}
                            <ErrorNotice className="mt-2">{error}</ErrorNotice>
                        </>
                    )}
                </div>
            </article>
            {reporting && <ReportDialog targetType="POST" targetId={post.id} onClose={() => setReporting(false)} />}
            {hiding && <HideDialog targetType="POST" targetId={post.id} noun="게시글" onHidden={removeRow} onClose={() => setHiding(false)} />}
        </li>
    )
}

export function FeedPostsSkeleton({ count = 4, className = '' }) {
    return (
        <ul aria-busy="true" className={`divide-y divide-mb-border ${className}`}>
            {Array.from({ length: count }, (_, index) => (
                <li key={index} className="flex gap-3 px-5 pb-2.5 pt-4 md:px-0">
                    <Skeleton circle width={36} height={36} />
                    <div className="min-w-0 flex-1">
                        <Skeleton width={140} height={14} />
                        <Skeleton containerClassName="mt-1.5 block" width="55%" height={15} />
                        <Skeleton containerClassName="mt-1.5 block" width="85%" height={15} />
                        <Skeleton containerClassName="mb-2 mt-4 block" width={140} height={16} />
                    </div>
                </li>
            ))}
        </ul>
    )
}
