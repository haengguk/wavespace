import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { useCardLink } from '../../hooks/useCardLink'
import useLikeToggle from '../../hooks/useLikeToggle'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { logError } from '../../utils/logError'
import { authorName } from '../../utils/userName'
import { contentMenuItems } from '../content/contentMenu'
import { DeleteConfirm } from '../content/OwnerActions'
import ReactionRow from '../content/ReactionRow'
import ReportDialog from '../content/ReportDialog'
import { Avatar, Button, ErrorNotice, ExpandableComment, OverflowMenu, Skeleton, UserLink } from '../ui'
import { SOFT_GROUP_FOCUS_CLASS } from '../ui/fieldClass'
import MusicEmbed from './MusicEmbed'
import { shake } from '../../utils/kick'

const HOT_POST_SCORE = 10
const ITEM = 'flex gap-3 px-5 py-5 lg:px-6'
const EDIT_FIELD = 'block w-full border-0 bg-transparent p-0 text-base text-mb-text placeholder:text-mb-text-2 focus:outline-none md:text-body'

function EditForm({ post, onSaved, onCancel }) {
    const [title, setTitle] = useState(post.title || '')
    const [content, setContent] = useState(post.content || '')
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [titleMissing, setTitleMissing] = useState(false)
    const titleRef = useRef(null)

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
            const response = await api.put(`/api/board/${post.id}`, { title: title.trim(), content: content.trim() })
            onSaved(response.data)
        } catch (err) {
            logError(err)
            setError(err.response?.data?.message || '글을 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setSaving(false)
        }
    }

    return (
        <form onSubmit={save} className={`mb-tile mt-2 !rounded-[14px] p-3.5 ${SOFT_GROUP_FOCUS_CLASS}`}>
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
                className={`${EDIT_FIELD} font-bold md:text-base ${titleMissing ? 'placeholder:!text-mb-danger' : ''}`}
            />
            {titleMissing && <p id={`edit-title-error-${post.id}`} role="alert" className="sr-only">제목을 입력해 주세요.</p>}
            <label htmlFor={`edit-content-${post.id}`} className="sr-only">본문</label>
            <textarea
                id={`edit-content-${post.id}`}
                autoFocus
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className={`${EDIT_FIELD} mt-2 max-h-[50dvh] min-h-24 resize-none leading-[1.6] [field-sizing:content]`}
            />
            <ErrorNotice className="mt-2">{error}</ErrorNotice>
            <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={onCancel} disabled={saving}>취소</Button>
                <Button type="submit" size="sm" loading={saving} disabled={!content.trim()} className="px-4">{saving ? '저장 중' : '저장'}</Button>
            </div>
        </form>
    )
}

// 피드 한 글. 왼쪽 40px 아바타 축, 오른쪽 열에 작성자 줄 → 제목 → 본문 네 줄 → 첨부 곡 → 반응이 한 기준선으로 쌓임.
// 빈 곳을 누르면 글 상세, 안쪽 링크·단추는 각자 동작. 수정은 그 자리에서
export default function FeedPost({ post, now, onUpdated, onRemoved }) {
    const { user } = useAuth()
    const toast = useToast()
    const postUrl = `/board/${post.id}`
    const openPost = useCardLink(postUrl)
    const [like, toggleLike] = useLikeToggle(`/api/board/${post.id}/like`, post.liked, post.likeCount, '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    const [editing, setEditing] = useState(false)
    const [confirming, setConfirming] = useState(false)
    const [reporting, setReporting] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const menuButtonRef = useRef(null)
    const wasEditingRef = useRef(false)
    const author = authorName(post.username)
    const relative = formatRelativeTime(post.createdAt, now)
    const isOwner = Boolean(user?.username) && user.username === post.username
    const isHot = (post.likeCount || 0) + (post.commentCount || 0) >= HOT_POST_SCORE
    const menuItems = editing ? [] : contentMenuItems({
        user,
        isOwner,
        onEdit: () => { setConfirming(false); setEditing(true) },
        onDelete: () => setConfirming(true),
        onReport: () => setReporting(true),
    })

    // 수정을 마치거나 취소해 누른 단추가 사라지면 초점을 ··· 단추로 복귀
    useEffect(() => {
        const active = document.activeElement
        if (wasEditingRef.current && !editing && (!active || active === document.body)) menuButtonRef.current?.focus()
        wasEditingRef.current = editing
    }, [editing])

    const remove = async () => {
        setBusy(true)
        setError('')
        try {
            await api.delete(`/api/board/${post.id}`)
            toast('글을 삭제했습니다.')
            onRemoved(post.id)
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
        <li>
            <article
                onClick={editing ? undefined : openPost}
                className={`${ITEM} ${editing ? '' : 'cursor-pointer transition-colors duration-150 [@media(hover:hover)]:hover:bg-[color-mix(in_srgb,var(--mb-surface-2)_50%,var(--mb-surface))]'}`}
            >
                <UserLink decorative userId={post.userId} username={post.username} className="shrink-0 self-start rounded-full">
                    <Avatar name={author} path={post.avatarPath} size={40} />
                </UserLink>
                <div className="min-w-0 flex-1">
                    <div className="flex min-h-6 items-center gap-2">
                        <p className="flex min-w-0 flex-1 items-baseline gap-x-1.5 text-sm text-mb-text-2">
                            <span className="mb-hit-box min-w-0 truncate">
                                <UserLink userId={post.userId} username={post.username} className="mb-hit text-sm font-semibold text-mb-text hover:underline">
                                    {author}
                                </UserLink>
                            </span>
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
                        <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-2.5 -mr-3" />
                    </div>

                    {editing ? (
                        <EditForm post={post} onSaved={finishEdit} onCancel={() => finishEdit(null)} />
                    ) : (
                        <>
                            {post.title && (
                                <h2 className="mt-1 text-base font-bold leading-snug text-mb-text [overflow-wrap:anywhere]">{post.title}</h2>
                            )}
                            {post.content && (
                                <ExpandableComment
                                    text={post.content}
                                    lines={4}
                                    className="mt-1 max-w-[62ch] whitespace-pre-wrap text-body leading-[1.6] text-mb-text [overflow-wrap:anywhere]"
                                />
                            )}
                            {post.songTitle && <MusicEmbed source={post} className="mt-3" />}

                            <ReactionRow
                                url={postUrl}
                                likeCount={like.count}
                                liked={like.liked}
                                commentCount={post.commentCount}
                                onToggleLike={toggleLike}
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
        </li>
    )
}

export function FeedPostsSkeleton({ count = 4 }) {
    return (
        <ul aria-busy="true" className="divide-y divide-mb-border">
            {Array.from({ length: count }, (_, index) => (
                <li key={index} className={ITEM}>
                    <Skeleton circle width={40} height={40} />
                    <div className="min-w-0 flex-1">
                        <Skeleton width={160} height={14} />
                        <Skeleton containerClassName="mt-2.5 block" width="85%" height={15} />
                        <Skeleton containerClassName="mt-1.5 block" width="60%" height={15} />
                        <Skeleton containerClassName="mt-4 block" width={140} height={16} />
                    </div>
                </li>
            ))}
        </ul>
    )
}
