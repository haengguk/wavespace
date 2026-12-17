import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentLink from '../components/content/CommentLink'
import CommentSection from '../components/content/CommentSection'
import { contentMenuItems } from '../components/content/contentMenu'
import CopyLinkButton from '../components/content/CopyLinkButton'
import LikeButton from '../components/content/LikeButton'
import { DeleteConfirm } from '../components/content/OwnerActions'
import ReportDialog from '../components/content/ReportDialog'
import UnsavedDialog from '../components/content/UnsavedDialog'
import SubjectRow from '../components/review/SubjectRow'
import { Avatar, BackButton, Button, EmptyState, ErrorNotice, OverflowMenu, Skeleton, UserLink, FIELD_CLASS } from '../components/ui'
import { isDirectEntry, replacedState } from '../utils/directEntry'
import { formatDateTime } from '../utils/formatDate'
import { logError } from '../utils/logError'
import { reviewSubject } from '../utils/reviewSubject'
import { authorName } from '../utils/userName'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useUnsavedGuard from '../hooks/useUnsavedGuard'

// 목록 화면과 달리 사이드바 없이 본문·댓글을 가운데 760px 한 열로
const PAGE = 'mx-auto max-w-[840px] px-5 pb-8 md:px-10 md:pb-16'
const FIELD = `${FIELD_CLASS} py-2`

function PostDetailSkeleton() {
    return (
        <div className={`${PAGE} pt-2 md:pt-6`} aria-busy="true">
            <div className="mt-[60px] flex items-center gap-3 md:mt-[68px]">
                <Skeleton circle width={48} height={48} />
                <div>
                    <Skeleton width={120} height={17} />
                    <Skeleton width={90} height={14} />
                </div>
            </div>
            <Skeleton containerClassName="mt-6 block" width="70%" height={36} />
            <Skeleton containerClassName="mt-4 block" count={4} height={18} />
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
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const hasPostRef = useRef(false)
    const likePendingRef = useRef(false)
    const [isEditingPost, setIsEditingPost] = useState(false)
    const [discardAsk, setDiscardAsk] = useState(false)
    const [editTitle, setEditTitle] = useState('')
    const [editContent, setEditContent] = useState('')
    const [postActionLoading, setPostActionLoading] = useState(false)
    const [confirmPostDelete, setConfirmPostDelete] = useState(false)
    const [reporting, setReporting] = useState(false)
    const menuButtonRef = useRef(null)
    const [postError, setPostError] = useState('')
    const editDirty = isEditingPost && Boolean(post) && (editTitle !== (post.title || '') || editContent !== (post.content || ''))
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

        const previousPost = { ...post }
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
            setPost(previousPost)
        } finally {
            likePendingRef.current = false
        }
    }


    const startPostEdit = () => {
        setEditTitle(post.title)
        setEditContent(post.content)
        setConfirmPostDelete(false)
        setPostError('')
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

    const menuItems = contentMenuItems({
        user,
        isOwner: isPostOwner,
        onEdit: startPostEdit,
        onDelete: () => setConfirmPostDelete(true),
        onReport: () => setReporting(true),
    })

    return (
        <div className={`${PAGE} pt-2 md:pt-6`}>
            <BackButton label="커뮤니티" onClick={() => (isDirectEntry(location) ? navigate('/community') : navigate(-1))} />

            <article className="mt-4 md:mt-6">
                <div className="flex items-center gap-3">
                    <UserLink decorative userId={post.userId} username={post.username} className="shrink-0 rounded-full">
                        <Avatar name={authorName(post.username)} path={post.avatarPath} size={48} />
                    </UserLink>
                    <div className="min-w-0 flex-1">
                        <p className="mb-hit-box truncate text-lead font-semibold leading-snug text-mb-text">
                            <UserLink userId={post.userId} username={post.username} className="mb-hit hover:underline">{authorName(post.username)}</UserLink>
                        </p>
                        <p className="mt-0.5 text-sm text-mb-text-2">
                            <time dateTime={post.createdAt}>{formatDateTime(post.createdAt)}</time>
                        </p>
                    </div>
                    {!isEditingPost && <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-mr-3 self-start" />}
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

                {isEditingPost ? (
                    <form
                        onSubmit={handleUpdatePost}
                        onKeyDown={(event) => {
                            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && !postActionLoading) {
                                event.preventDefault()
                                event.currentTarget.requestSubmit()
                            }
                        }}
                        className="mt-6"
                    >
                        <label htmlFor="edit-title" className="block text-title font-semibold">제목</label>
                        <input
                            id="edit-title"
                            autoFocus
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className={`${FIELD} mt-2`}
                            required
                        />
                        <label htmlFor="edit-content" className="mt-4 block text-title font-semibold">본문</label>
                        <textarea
                            id="edit-content"
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className={`${FIELD} mt-2 min-h-64 resize-y leading-relaxed`}
                            required
                        />
                        <ErrorNotice className="mt-2">{postError}</ErrorNotice>
                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="secondary" onClick={cancelPostEdit} disabled={postActionLoading}>취소</Button>
                            <Button type="submit" loading={postActionLoading} disabled={!editTitle.trim() || !editContent.trim()}>
                                {postActionLoading ? '저장 중' : '변경 저장'}
                            </Button>
                        </div>
                    </form>
                ) : (
                    <>
                        <h1 className="mt-6 text-headline font-bold leading-tight tracking-[-0.03em] text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] md:text-display-md">{post.title}</h1>
                        <p className="mt-4 max-w-[68ch] whitespace-pre-wrap text-lead leading-[1.75] text-mb-text [overflow-wrap:anywhere]">{post.content}</p>
                        {post.songTitle && (
                            <SubjectRow source={post} subject={reviewSubject(post)} linkState={{ backLabel: '게시글' }} className="mt-8" />
                        )}

                        <div className="mt-8 border-y border-mb-border py-2">
                            <div className="-ml-2 flex flex-wrap items-center gap-1">
                                <LikeButton label="게시글 좋아요" count={post.likeCount} liked={post.liked} onClick={handlePostLike} />
                                <CommentLink to="#comments" replace state={replacedState(location)} count={post.commentCount} />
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
                count={post.commentCount}
                onChanged={fetchPost}
                className="mt-12"
            />
            {reporting && <ReportDialog targetType="POST" targetId={post.id} onClose={() => setReporting(false)} />}
            {unsavedPending && <UnsavedDialog onStay={stay} onLeave={confirmLeave} />}
            {discardAsk && (
                <UnsavedDialog
                    title="고친 내용을 버리시겠습니까?"
                    description="지금 취소하면 이 글에서 고친 제목과 내용이 사라집니다."
                    leaveLabel="고친 내용 버리기"
                    stayLabel="계속 수정"
                    onStay={() => setDiscardAsk(false)}
                    onLeave={discardPostEdit}
                />
            )}
        </div>
    )
}
