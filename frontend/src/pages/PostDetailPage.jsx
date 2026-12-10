import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentSection from '../components/content/CommentSection'
import LikeButton from '../components/content/LikeButton'
import OwnerActions from '../components/content/OwnerActions'
import ReportButton from '../components/content/ReportButton'
import UnsavedDialog from '../components/content/UnsavedDialog'
import { ArtistLink, Avatar, BackButton, Button, CoverArt, EmptyState, ErrorNotice, Skeleton, UserLink, FIELD_CLASS } from '../components/ui'
import { formatDateTime } from '../utils/formatDate'
import { logError } from '../utils/logError'
import { authorName } from '../utils/userName'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useUnsavedGuard from '../hooks/useUnsavedGuard'

// 목록 화면과 달리 사이드바 없이 본문·댓글을 가운데 한 단으로
const PAGE = 'mx-auto max-w-3xl px-4 pb-8 md:px-6 md:pb-16'
const FIELD = `${FIELD_CLASS} py-2`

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
            navigate('/board', { replace: true })
        } catch (err) {
            logError(err)
            setPostError(err.response?.data?.message || '글을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setPostActionLoading(false)
            setConfirmPostDelete(false)
        }
    }


    const isPostOwner = Boolean(user?.username && post?.username === user.username)

    if (loading) {
        return (
            <div className={`${PAGE} pt-6`} aria-busy="true">
                <Skeleton height={44} width={88} borderRadius={8} />
                <Skeleton height={320} borderRadius={8} className="mt-2" />
            </div>
        )
    }

    if (loadError || !post) {
        return (
            <div className={`${PAGE} pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role={loadError === 'failed' ? 'alert' : undefined}
                    title={loadError === 'failed' ? '게시글을 불러오지 못했습니다' : '게시글을 찾을 수 없습니다'}
                    description={loadError === 'failed' ? '네트워크 상태를 확인하고 다시 시도해 주세요.' : '삭제되었거나 주소가 잘못되었을 수 있습니다.'}
                    actionLabel={loadError === 'failed' ? '다시 시도' : '목록으로'}
                    actionTo={loadError === 'failed' ? undefined : '/board'}
                    onAction={loadError === 'failed' ? () => { setLoading(true); fetchPost() } : undefined}
                />
            </div>
        )
    }

    return (
        <div className={`${PAGE} pt-2 md:pt-6`}>
            <BackButton label="목록" onClick={() => (location.key !== 'default' ? navigate(-1) : navigate('/board'))} />

            <article className="mt-1 rounded-lg border border-mb-border/80 bg-mb-surface p-4 md:mt-2 md:p-5">
                <div className="flex items-center gap-3">
                    <UserLink decorative userId={post.userId} username={post.username} className="shrink-0">
                        <Avatar name={authorName(post.username)} path={post.avatarPath} size={40} />
                    </UserLink>
                    <div className="min-w-0">
                        <p className="font-semibold text-mb-text">
                            <UserLink userId={post.userId} username={post.username} className="hover:underline">{authorName(post.username)}</UserLink>
                        </p>
                        <p className="text-sm text-mb-text-2">
                            {formatDateTime(post.createdAt)}
                        </p>
                    </div>
                </div>

                {isEditingPost ? (
                    <form
                        onSubmit={handleUpdatePost}
                        onKeyDown={(event) => {
                            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && !postActionLoading) {
                                event.preventDefault()
                                event.currentTarget.requestSubmit()
                            }
                        }}
                        className="mt-4"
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
                        <h1 className="mt-4 text-headline font-bold leading-tight text-mb-text [overflow-wrap:anywhere]">{post.title}</h1>
                        <p className="mt-3 max-w-[68ch] whitespace-pre-wrap text-base leading-relaxed text-mb-text [overflow-wrap:anywhere]">
                            {post.content}
                        </p>

                        {/* 곡 링크가 묶음 전체를 덮고, 아티스트 이름만 그 위로 올라와 아티스트 화면으로 */}
                        {post.songTitle && (
                            <div className="relative mt-4 flex items-center gap-3 rounded-lg bg-mb-surface-2 p-3 hover:bg-mb-border">
                                <CoverArt src={post.songImageUrl} alt="" size={48} />
                                <span className="min-w-0">
                                    <Link
                                        to={`/songs/${post.songItunesTrackId || post.songId}`}
                                        state={{ backLabel: '게시글' }}
                                        className="block truncate rounded font-semibold text-mb-text after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"
                                    >
                                        {post.songTitle}
                                    </Link>
                                    <span className="block truncate text-sm text-mb-text-2">
                                        <ArtistLink name={post.songArtist} itunesArtistId={post.songItunesArtistId} />
                                    </span>
                                </span>
                            </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                            <LikeButton label="게시글 좋아요" count={post.likeCount} liked={post.liked} onClick={handlePostLike} />
                            {isPostOwner && (
                                <OwnerActions
                                    itemLabel="게시글"
                                    confirming={confirmPostDelete}
                                    loading={postActionLoading}
                                    onEdit={startPostEdit}
                                    onRequestDelete={() => setConfirmPostDelete(true)}
                                    onConfirmDelete={handleDeletePost}
                                    onCancelDelete={() => setConfirmPostDelete(false)}
                                />
                            )}
                            {!isPostOwner && <ReportButton targetType="POST" targetId={post.id} />}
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
            />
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
