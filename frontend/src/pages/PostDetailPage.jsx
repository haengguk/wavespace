import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentSection from '../components/content/CommentSection'
import { contentMenuItems } from '../components/content/contentMenu'
import CopyLinkButton from '../components/content/CopyLinkButton'
import LikeButton from '../components/content/LikeButton'
import { DeleteConfirm } from '../components/content/OwnerActions'
import { REACTION } from '../components/content/reactionClass'
import ReportDialog from '../components/content/ReportDialog'
import UnsavedDialog from '../components/content/UnsavedDialog'
import MusicEmbed from '../components/community/MusicEmbed'
import { isSameSong, songChange, songFromPost, songSource } from '../components/community/songAttachment'
import SongAttachButton from '../components/community/SongAttachButton'
import SongPicker from '../components/community/SongPicker'
import FollowButton from '../components/follow/FollowButton'
import SongVideo from '../components/song/SongVideo'
import { Avatar, BackButton, Button, EmptyState, ErrorNotice, LinkedText, OverflowMenu, Skeleton, UserLink } from '../components/ui'
import { CANVAS_FIELD_CLASS } from '../components/ui/fieldClass'
import { openedPointerFocusProps } from '../components/ui/pointerFocus'
import { isDirectEntry, replacedState } from '../utils/directEntry'
import { formatDate, formatDateTime } from '../utils/formatDate'
import { formatRelativeTime } from '../utils/formatRelativeTime'
import { firstVideo } from '../utils/links'
import { logError } from '../utils/logError'
import { WITHDRAWN_NAME, authorName } from '../utils/userName'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useUnsavedGuard from '../hooks/useUnsavedGuard'

// 피드와 같은 대화 폭의 가운데 620px 한 열
const PAGE = 'mx-auto max-w-[660px] px-5 pb-8 md:pb-16'

function PostDetailSkeleton() {
    return (
        <div className={`${PAGE} pt-2 md:pt-4`} aria-busy="true">
            <div className="mt-[52px] flex items-center gap-3">
                <Skeleton circle width={40} height={40} />
                <div>
                    <Skeleton width={120} height={15} />
                    <Skeleton width={70} height={14} />
                </div>
            </div>
            <Skeleton containerClassName="mt-4 block" width="60%" height={20} />
            <Skeleton containerClassName="mt-3 block" count={3} height={17} />
        </div>
    )
}

export default function PostDetailPage() {
    const { postId } = useParams()
    const navigate = useNavigate()
    const toast = useToast()
    const location = useLocation()
    const { user } = useAuth()

    const [post, setPost] = useState(null)
    useDocumentTitle(post?.title || '게시글')
    const [now] = useState(() => Date.now())
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const hasPostRef = useRef(false)
    const likePendingRef = useRef(false)
    const [isEditingPost, setIsEditingPost] = useState(false)
    const [editFocusProps, setEditFocusProps] = useState(null)
    const [discardAsk, setDiscardAsk] = useState(false)
    const [editTitle, setEditTitle] = useState('')
    const [editContent, setEditContent] = useState('')
    // 수정을 시작할 때의 곡과 지금 고른 곡
    const [attachedSong, setAttachedSong] = useState(null)
    const [editSong, setEditSong] = useState(null)
    const [pickerOpen, setPickerOpen] = useState(false)
    const editContentRef = useRef(null)
    const [postActionLoading, setPostActionLoading] = useState(false)
    const [confirmPostDelete, setConfirmPostDelete] = useState(false)
    const [reporting, setReporting] = useState(false)
    const menuButtonRef = useRef(null)
    const [postError, setPostError] = useState('')
    const editDirty = isEditingPost && Boolean(post) && (editTitle !== (post.title || '') || editContent !== (post.content || '') || !isSameSong(attachedSong, editSong))
    const { pending: unsavedPending, confirmLeave, stay } = useUnsavedGuard(editDirty)

    const goLogin = () => navigate('/login', { state: { from: location } })

    const fetchPost = useCallback(async () => {
        try {
            const res = await api.get(`/api/board/${postId}`)
            setPost(res.data)
            hasPostRef.current = true
            setLoadError('')
        } catch (err) {
            logError(err)
            // 본문을 이미 보여 주는 중이면 갱신 실패로 화면을 바꾸지 않는다.
            if (!hasPostRef.current) setLoadError(err.response?.status === 404 ? 'notfound' : 'failed')
        } finally {
            setLoading(false)
        }
    }, [postId])

    useEffect(() => {
        fetchPost()
    }, [fetchPost])

    const handlePostLike = async () => {
        if (!user) {
            goLogin()
            return
        }
        if (likePendingRef.current) return
        likePendingRef.current = true

        const previousPost = post
        setPostError('')
        setPost((prev) => ({
            ...prev,
            liked: !prev.liked,
            likeCount: Math.max((prev.likeCount || 0) + (prev.liked ? -1 : 1), 0),
        }))

        try {
            await api.post(`/api/board/${postId}/like`)
            fetchPost()
        } catch (err) {
            logError(err)
            setPostError(err.response?.data?.message || '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            // 그 사이 바뀌었을 수 있는 팔로우 여부는 그대로 두고 좋아요만 되돌림
            setPost((prev) => ({ ...prev, liked: previousPost.liked, likeCount: previousPost.likeCount }))
        } finally {
            likePendingRef.current = false
        }
    }


    const startPostEdit = () => {
        setEditTitle(post.title)
        setEditContent(post.content)
        const song = songFromPost(post)
        setAttachedSong(song)
        setEditSong(song)
        setConfirmPostDelete(false)
        setPostError('')
        setEditFocusProps(openedPointerFocusProps())
        setIsEditingPost(true)
    }

    const discardPostEdit = () => {
        setDiscardAsk(false)
        setIsEditingPost(false)
        setEditTitle('')
        setEditContent('')
    }

    // 고친 내용이 있으면 바로 버리지 않고 확인
    const cancelPostEdit = () => {
        if (editDirty) setDiscardAsk(true)
        else discardPostEdit()
    }

    const handleUpdatePost = async (e) => {
        e.preventDefault()
        if (!editTitle.trim() || !editContent.trim()) return

        setPostActionLoading(true)
        setPostError('')
        try {
            const res = await api.put(`/api/board/${postId}`, {
                title: editTitle.trim(),
                content: editContent.trim(),
                ...songChange(attachedSong, editSong),
            })
            setPost(res.data)
            setIsEditingPost(false)
            toast('글을 수정했습니다.')
        } catch (err) {
            logError(err)
            setPostError(err.response?.data?.message || '글을 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setPostActionLoading(false)
        }
    }

    const pickEditSong = (picked) => {
        // 곡 찾기 창이 사라진 뒤에야 바깥 입력칸이 초점을 받음
        flushSync(() => {
            setEditSong(picked)
            setPickerOpen(false)
        })
        editContentRef.current?.focus({ preventScroll: true })
    }

    const handleDeletePost = async () => {
        setPostActionLoading(true)
        setPostError('')
        try {
            await api.delete(`/api/board/${postId}`)
            toast('글을 삭제했습니다.')
            navigate('/community', { replace: true })
        } catch (err) {
            logError(err)
            setPostError(err.response?.data?.message || '글을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setPostActionLoading(false)
            setConfirmPostDelete(false)
        }
    }


    // 댓글 입력 줄이 바로 아래라 '댓글'을 누르면 그 칸으로. 로그인 전이라 칸이 없으면 댓글 자리로 이동
    const focusCommentField = (event) => {
        const field = document.getElementById('new-comment')
        if (!field || event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        field.focus()
    }

    const handleFollowChange = (followedByMe) => setPost((current) => ({ ...current, followedByMe }))

    const isPostOwner = Boolean(user?.username && post?.username === user.username)

    if (loading) return <PostDetailSkeleton />

    if (loadError || !post) {
        return (
            <div className={`${PAGE} pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role={loadError === 'failed' ? 'alert' : undefined}
                    title={loadError === 'failed' ? '게시글을 불러오지 못했습니다' : '게시글을 찾을 수 없습니다'}
                    description={loadError === 'failed' ? '네트워크 상태를 확인하고 다시 시도해 주세요.' : '삭제되었거나 주소가 잘못되었을 수 있습니다.'}
                    actionLabel={loadError === 'failed' ? '다시 시도' : '목록으로'}
                    actionTo={loadError === 'failed' ? undefined : '/community'}
                    onAction={loadError === 'failed' ? () => { setLoading(true); fetchPost() } : undefined}
                />
            </div>
        )
    }

    const video = firstVideo(post.content)
    const relative = formatRelativeTime(post.createdAt, now)
    // 일주일이 지난 글은 상대 시간도 날짜라, 아래 집계 줄의 날짜와 겹치지 않게 이름만
    const recent = relative !== formatDate(post.createdAt)
    const author = authorName(post.username)
    const canFollow = Boolean(post.userId) && post.username !== WITHDRAWN_NAME
    const menuItems = contentMenuItems({
        user,
        isOwner: isPostOwner,
        onEdit: startPostEdit,
        onDelete: () => setConfirmPostDelete(true),
        onReport: () => setReporting(true),
    })

    return (
        <div className={`${PAGE} pt-2 md:pt-4`}>
            <BackButton label="커뮤니티" className="!-ml-[22px]" onClick={() => (isDirectEntry(location) ? navigate('/community') : navigate(-1))} />

            {/* 작성자 → 제목 → 본문 → 본문에 적힌 첫 YouTube 영상 → 첨부 곡 → 날짜·집계 → 선으로 묶은 반응 줄, 바로 아래로 댓글 입력과 댓글 */}
            <article className={`mt-2 ${isEditingPost ? 'border-b border-mb-border pb-3' : ''}`}>
                {isEditingPost ? (
                    <form
                        onSubmit={handleUpdatePost}
                        onKeyDown={(event) => {
                            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && !postActionLoading) {
                                event.preventDefault()
                                event.currentTarget.requestSubmit()
                            }
                        }}
                        {...editFocusProps}
                        className="-mx-2"
                    >
                        <label htmlFor="edit-title" className="sr-only">제목</label>
                        <input
                            id="edit-title"
                            autoFocus
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="제목"
                            className={`${CANVAS_FIELD_CLASS} py-2 text-section font-extrabold tracking-[-0.025em]`}
                            required
                        />
                        <div aria-hidden="true" className="mx-2 mt-0.5 h-px bg-mb-border" />
                        <label htmlFor="edit-content" className="sr-only">본문</label>
                        <textarea
                            ref={editContentRef}
                            id="edit-content"
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            placeholder="본문"
                            className={`${CANVAS_FIELD_CLASS} mt-1 max-h-[60dvh] min-h-40 resize-none py-2 text-base leading-[1.7] [field-sizing:content]`}
                            required
                        />
                        {editSong && (
                            <MusicEmbed
                                source={songSource(editSong)}
                                onRemove={() => { setEditSong(null); editContentRef.current?.focus({ preventScroll: true }) }}
                                className="mx-2 mt-2"
                            />
                        )}
                        <ErrorNotice className="mx-2 mt-2">{postError}</ErrorNotice>
                        <div className="mt-3 flex items-center justify-between gap-2 px-2 pb-1">
                            <SongAttachButton song={editSong} onClick={() => setPickerOpen(true)} />
                            <div className="flex items-center gap-1.5">
                                <Button variant="ghost" size="sm" onClick={cancelPostEdit} disabled={postActionLoading}>취소</Button>
                                <Button type="submit" size="sm" loading={postActionLoading} disabled={!editTitle.trim() || !editContent.trim()} className="px-4">
                                    {postActionLoading ? '저장 중' : '저장'}
                                </Button>
                            </div>
                        </div>
                    </form>
                ) : (
                    <>
                        <div className="flex items-center gap-3">
                            <UserLink decorative userId={post.userId} username={post.username} className="shrink-0 rounded-full">
                                <Avatar name={author} path={post.avatarPath} size={40} />
                            </UserLink>
                            <div className="min-w-0 flex-1">
                                <p className="text-body leading-tight [overflow-wrap:anywhere]">
                                    <UserLink userId={post.userId} username={post.username} className="mb-hit font-bold text-mb-text hover:underline">{author}</UserLink>
                                </p>
                                {recent && (
                                    <p className="mt-0.5 text-sm leading-tight text-mb-text-2">
                                        <time dateTime={post.createdAt}>{relative}</time>
                                    </p>
                                )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                                {canFollow && (
                                    <FollowButton
                                        userId={post.userId}
                                        username={post.username}
                                        avatarPath={post.avatarPath}
                                        followed={Boolean(post.followedByMe)}
                                        onChange={handleFollowChange}
                                        emphasis="line"
                                        size="sm"
                                        className="!min-w-[72px]"
                                    />
                                )}
                                <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-1 -mr-3" />
                            </div>
                        </div>
                        {confirmPostDelete && (
                            <DeleteConfirm
                                itemLabel="게시글"
                                loading={postActionLoading}
                                onConfirm={handleDeletePost}
                                onCancel={() => setConfirmPostDelete(false)}
                                returnFocusRef={menuButtonRef}
                                className="-mr-3 mt-2 flex flex-wrap items-center justify-end gap-x-2 gap-y-1"
                            />
                        )}

                        {post.title && <h1 className="mt-4 text-section font-extrabold leading-[1.35] tracking-[-0.025em] text-mb-text [overflow-wrap:anywhere]">{post.title}</h1>}
                        <p className={`${post.title ? 'mt-1.5' : 'mt-4'} whitespace-pre-wrap text-base leading-[1.7] text-mb-text [overflow-wrap:anywhere]`}><LinkedText text={post.content} /></p>
                        {video && <SongVideo key={video.id} videoId={video.id} start={video.start} title={post.title} className="mt-4 !rounded-[14px]" />}
                        {post.songTitle && <MusicEmbed source={post} size="lg" backLabel="게시글" className="mt-4" />}

                        <p className="mt-4 text-sm text-mb-text-2">
                            <time dateTime={post.createdAt}>{formatDateTime(post.createdAt)}</time>
                            {` · 좋아요 ${post.likeCount || 0} · 댓글 ${post.commentCount || 0}`}
                        </p>
                        <div className="mt-3 flex items-center border-y border-mb-border py-1">
                            <div className="-ml-2 flex flex-wrap items-center gap-x-2">
                                <LikeButton hideCount label="게시글 좋아요" count={post.likeCount} liked={post.liked} onClick={handlePostLike} />
                                <Link
                                    to="#comments"
                                    replace
                                    state={replacedState(location)}
                                    aria-label={`댓글 ${post.commentCount || 0}개 보기`}
                                    onClick={focusCommentField}
                                    className={`${REACTION} text-mb-text-2`}
                                >
                                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                    댓글
                                </Link>
                                <CopyLinkButton />
                            </div>
                        </div>
                        <ErrorNotice className="mt-2">{postError}</ErrorNotice>
                    </>
                )}
            </article>

            <CommentSection
                key={postId}
                baseUrl={`/api/board/${postId}`}
                reportType="POST_COMMENT"
                withLikes
                variant="thread"
                placeholder={canFollow && !isPostOwner ? `${author}님에게 댓글 남기기` : undefined}
                count={post.commentCount}
                onChanged={fetchPost}
            />
            {pickerOpen && <SongPicker song={editSong} onPick={pickEditSong} onClose={() => setPickerOpen(false)} />}
            {reporting && <ReportDialog targetType="POST" targetId={post.id} onClose={() => setReporting(false)} />}
            {unsavedPending && <UnsavedDialog onStay={stay} onLeave={confirmLeave} />}
            {discardAsk && (
                <UnsavedDialog
                    title="고친 내용을 버리시겠습니까?"
                    description="지금 취소하면 이 글에서 고친 내용이 사라집니다."
                    leaveLabel="고친 내용 버리기"
                    stayLabel="계속 수정"
                    onStay={() => setDiscardAsk(false)}
                    onLeave={discardPostEdit}
                />
            )}
        </div>
    )
}
