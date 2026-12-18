import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { Avatar, Button, ErrorNotice, LinkedText, OverflowMenu, UserLink } from '../ui'
import { SOFT_GROUP_FOCUS_CLASS } from '../ui/fieldClass'
import { markPointerFocus } from '../ui/pointerFocus'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { logError } from '../../utils/logError'
import { WITHDRAWN_NAME } from '../../utils/userName'
import { hasSavedScroll, scrollKeyOf } from '../../utils/scrollPositions'
import { contentMenuItems } from './contentMenu'
import LikeButton from './LikeButton'
import { DeleteConfirm } from './OwnerActions'
import ReportDialog from './ReportDialog'

// 입력 상자는 회색 면 하나. 안쪽 입력칸은 테두리·바탕 없이 면에 녹이고, 초점은 면의 진한 고리로 표시
const COMPOSER = 'mb-tile rounded-[14px] p-3.5'
// 768px 미만 16px은 iOS Safari 확대 방지(FIELD_CLASS와 같은 기준)
const COMPOSER_FIELD = 'block w-full border-0 bg-transparent p-0 text-base leading-relaxed text-mb-text placeholder:text-mb-text-2 focus:outline-none md:text-body'
// 새 댓글 칸은 한 줄로 시작해 쓰는 만큼 늘어남. 안쪽 여백 5px은 한 줄일 때 옆 단추(36px)와 높이를 맞추는 값
const NEW_COMMENT_FIELD = `${COMPOSER_FIELD} max-h-[min(15rem,40dvh)] min-h-9 min-w-0 flex-1 resize-none overflow-y-auto py-[5px] [field-sizing:content]`
// 커뮤니티 글 상세(thread)의 입력칸. 흰 바탕에 녹이고 초점은 키보드로 들어왔을 때만 안쪽 테두리. 좌우 8px은 그 테두리와 글자 사이
const THREAD_FIELD = 'block w-full min-w-0 resize-none rounded-[10px] border-0 bg-transparent px-2 text-base leading-relaxed text-mb-text placeholder:text-mb-text-2 focus-visible:outline-offset-[-2px] md:text-body'
const COMMENT_PAGE_SIZE = 50
const COMMENT_ANCHOR = /^#comment-(\d+)$/
// 알림 등으로 들어온 댓글을 강조해 두는 시간
const ANCHOR_HOLD_MS = 2400
const ANCHOR_SETTLE_MS = 1500
const ANCHOR_LIMIT_MS = 6000
// 화면에 막 들어왔을 때 높이 변화가 이만큼 멈추면 이동, 계속 바뀌어도 최대 대기 뒤에는 이동
const ARRIVAL_QUIET_MS = 180
const ARRIVAL_WAIT_MS = 900
const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown']

// 게시글·리스트 공용 댓글 영역. baseUrl 아래 /comments 를 쓰며, 댓글 좋아요는 withLikes 일 때만 그림.
// onChanged 는 댓글을 더하거나 지운 뒤 부모가 댓글 수를 다시 읽도록 알림.
// variant thread 는 커뮤니티 글 상세: 회색 상자와 보이는 제목 없이 본문 반응 줄에 바로 이어지는 입력 줄과 아바타 열 댓글.
// foldAt 은 처음에 보일 댓글 수. 댓글 아래에 다른 내용이 이어지는 화면에서 나머지를 '댓글 더 보기'로 접음.
export default function CommentSection({ baseUrl, reportType, withLikes = false, count, onChanged, foldAt = 0, variant = 'default', placeholder = '댓글을 입력해 주세요', className = variant === 'thread' ? '' : 'mt-5 md:mt-8' }) {
    const navigate = useNavigate()
    const location = useLocation()
    const navigationType = useNavigationType()
    const { user } = useAuth()
    const thread = variant === 'thread'
    const [now] = useState(() => Date.now())
    // 뒤로·앞으로 가기로 돌아온 화면은 보던 위치 복원이 우선이라 주소 조각 이동 생략
    const [restoring] = useState(() => navigationType === 'POP' && hasSavedScroll(scrollKeyOf(location)))

    const [comments, setComments] = useState([])
    const [commentsFailed, setCommentsFailed] = useState(false)
    const [commentsLast, setCommentsLast] = useState(true)
    const commentPageRef = useRef(0)
    const loadingMoreRef = useRef(false)
    const handledAnchorRef = useRef('')
    const arrivalKeyRef = useRef(location.key)
    const anchorRef = useRef({ node: null, timer: 0 })
    const [newComment, setNewComment] = useState('')
    const [commentLoading, setCommentLoading] = useState(false)
    const [editingCommentId, setEditingCommentId] = useState(null)
    const [editingComment, setEditingComment] = useState('')
    const [commentActionLoadingId, setCommentActionLoadingId] = useState(null)
    const [confirmCommentDeleteId, setConfirmCommentDeleteId] = useState(null)
    const [reportingCommentId, setReportingCommentId] = useState(null)
    const newCommentRef = useRef(null)
    const [commentError, setCommentError] = useState('')
    const [unfolded, setUnfolded] = useState(false)

    // field-sizing을 모르는 브라우저(iOS Safari)에서도 늘어나도록 내용 높이를 직접 지정. 등록해 비워지면 한 줄로 복귀
    const fitNewComment = useCallback(() => {
        const field = newCommentRef.current
        if (!field) return
        field.style.height = 'auto'
        field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
    }, [])

    useLayoutEffect(() => {
        fitNewComment()
    }, [newComment, fitNewComment])

    useEffect(() => {
        window.addEventListener('resize', fitNewComment)
        return () => window.removeEventListener('resize', fitNewComment)
    }, [fitNewComment])

    const commentsUrl = `${baseUrl}/comments`
    // 특정 댓글을 가리키는 주소로 들어오면 접지 않음
    const folded = foldAt > 0 && !unfolded && !COMMENT_ANCHOR.test(location.hash) && comments.length > foldAt
    const goLogin = () => navigate('/login', { state: { from: location } })

    // 더 보기로 늘린 범위를 유지하려고 지금까지 읽은 페이지 수만큼 다시 요청
    const fetchComments = useCallback(async () => {
        try {
            const pages = commentPageRef.current + 1
            let items = []
            let last = true
            for (let page = 0; page < pages; page += 1) {
                const res = await api.get(`${commentsUrl}?size=${COMMENT_PAGE_SIZE}&page=${page}`)
                items = items.concat(res.data.content || res.data)
                last = res.data.last ?? true
                if (last) break
            }
            setComments(items)
            setCommentsLast(last)
            setCommentsFailed(false)
        } catch (err) {
            logError('Failed to fetch comments', err)
            setCommentsFailed(true)
            setComments((prev) => prev.filter((comment) => !comment.pending))
        }
    }, [commentsUrl])

    const loadMoreComments = useCallback(async () => {
        if (loadingMoreRef.current) return
        loadingMoreRef.current = true
        try {
            const nextPage = commentPageRef.current + 1
            const res = await api.get(`${commentsUrl}?size=${COMMENT_PAGE_SIZE}&page=${nextPage}`)
            commentPageRef.current = nextPage
            setComments((prev) => prev.concat(res.data.content || []))
            setCommentsLast(res.data.last ?? true)
        } catch (err) {
            logError('Failed to load more comments', err)
            setCommentError('댓글을 더 불러오지 못했습니다.')
        } finally {
            loadingMoreRef.current = false
        }
    }, [commentsUrl])

    // 누른 단추가 사라져도 이어 읽을 수 있도록 새로 보이는 첫 댓글로 초점 이동
    const unfold = () => {
        flushSync(() => setUnfolded(true))
        document.getElementById(`comment-${comments[foldAt].id}`)?.focus({ preventScroll: true })
    }

    useEffect(() => {
        fetchComments()
    }, [fetchComments])

    // #comments 주소는 댓글 영역 머리로 부드럽게 이동.
    // 다른 화면에서 막 들어온 경우는 맨 위에서 본문·댓글 높이가 자리 잡을 때까지 기다린 뒤 한 번에 이동,
    // 이동 중·이동 뒤 높이가 바뀌면 같은 방식으로 목표만 다시 잡음. 높이 변화가 멈추거나 사용자가 직접 스크롤하면 중단
    useEffect(() => {
        if (restoring || location.hash !== '#comments') return undefined
        const section = document.getElementById('comments')
        if (!section) return undefined
        const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        const arrived = location.key === arrivalKeyRef.current

        let moved = false
        let initial = true
        let quietTimer = 0
        let settleTimer = 0
        let waitTimer = 0
        const stop = () => {
            observer.disconnect()
            window.clearTimeout(quietTimer)
            window.clearTimeout(settleTimer)
            window.clearTimeout(waitTimer)
            window.clearTimeout(limitTimer)
            USER_SCROLL_EVENTS.forEach((type) => window.removeEventListener(type, stop))
        }
        const move = () => {
            window.clearTimeout(quietTimer)
            window.clearTimeout(waitTimer)
            window.clearTimeout(settleTimer)
            settleTimer = window.setTimeout(stop, ANCHOR_SETTLE_MS)
            moved = true
            section.scrollIntoView({ behavior, block: 'start' })
        }
        const observer = new ResizeObserver(() => {
            const skip = initial && moved
            initial = false
            if (skip) return
            if (moved) {
                move()
                return
            }
            window.clearTimeout(quietTimer)
            quietTimer = window.setTimeout(move, ARRIVAL_QUIET_MS)
        })
        observer.observe(document.body)
        USER_SCROLL_EVENTS.forEach((type) => window.addEventListener(type, stop, { passive: true }))
        const limitTimer = window.setTimeout(stop, ANCHOR_LIMIT_MS)
        if (arrived) waitTimer = window.setTimeout(move, ARRIVAL_WAIT_MS)
        else move()
        return stop
    }, [location.hash, location.key, restoring])

    // #comment-{id} 주소는 그 댓글로 스크롤하고 잠깐 강조. 뒤쪽 페이지에 있으면 찾을 때까지 이어서 읽음.
    // 강조는 DOM 속성으로만 걸어 목록이 다시 그려져도 타이머와 무관하게 유지
    useEffect(() => {
        const match = COMMENT_ANCHOR.exec(location.hash)
        if (restoring || !match) return
        const key = `${location.key}${location.hash}`
        if (handledAnchorRef.current === key) return
        const target = document.getElementById(`comment-${match[1]}`)
        if (!target) {
            // 없는 댓글 앵커로 끝없이 페이지를 불러오지 않도록 최대 10페이지까지만 탐색
            if (!commentsLast && !commentsFailed && commentPageRef.current < 10) loadMoreComments()
            return
        }
        handledAnchorRef.current = key
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
        const anchor = anchorRef.current
        anchor.node?.removeAttribute('data-anchored')
        window.clearTimeout(anchor.timer)
        target.setAttribute('data-anchored', '')
        anchor.node = target
        anchor.timer = window.setTimeout(() => target.removeAttribute('data-anchored'), ANCHOR_HOLD_MS)
    }, [location.hash, location.key, comments, commentsLast, commentsFailed, loadMoreComments, restoring])

    useEffect(() => {
        const anchor = anchorRef.current
        return () => window.clearTimeout(anchor.timer)
    }, [])

    // 목록을 다시 받으면 읽은 페이지 수만큼 요청이 나가므로 좋아요는 그 댓글만 낙관적으로 뒤집음
    const flipLike = (commentId) => setComments((prev) => prev.map((comment) => (
        comment.id === commentId
            ? { ...comment, liked: !comment.liked, likeCount: Math.max((comment.likeCount || 0) + (comment.liked ? -1 : 1), 0) }
            : comment
    )))

    const handleCommentLike = async (commentId) => {
        if (!user) {
            goLogin()
            return
        }

        setCommentError('')
        flipLike(commentId)

        try {
            const res = await api.post(`${commentsUrl}/${commentId}/like`)
            // 응답에 좋아요 상태가 오면 그 값으로 확정, 본문이 없으면 뒤집은 값 유지
            const result = res?.data
            if (typeof result?.liked === 'boolean' && typeof result?.likeCount === 'number') {
                setComments((prev) => prev.map((comment) => (
                    comment.id === commentId ? { ...comment, liked: result.liked, likeCount: result.likeCount } : comment
                )))
            }
        } catch (err) {
            logError(err)
            setCommentError(err.response?.data?.message || '댓글 좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            // 그 사이 추가·수정된 다른 댓글을 덮어쓰지 않도록 이 댓글만 되돌림
            flipLike(commentId)
        }
    }

    const handleAddComment = async (e) => {
        e.preventDefault()

        // thread의 '등록'은 비어 있어도 켜 두므로 보내는 대신 입력칸으로
        if (!newComment.trim()) {
            setNewComment('')
            newCommentRef.current?.focus()
            return
        }
        if (!user) {
            goLogin()
            return
        }

        const tempId = Date.now()
        const optimisticComment = {
            id: tempId,
            content: newComment,
            username: user.username || '나',
            createdAt: new Date().toISOString(),
            likeCount: 0,
            pending: true,
        }

        setComments((prev) => [...prev, optimisticComment])
        // 새 댓글은 맨 뒤라 접혀 있으면 보이지 않음
        setUnfolded(true)
        const commentToSubmit = newComment
        setNewComment('')
        setCommentError('')
        setCommentLoading(true)

        try {
            const res = await api.post(commentsUrl, { comment: commentToSubmit })
            if (res.data?.id) {
                setComments((prev) => prev.map((comment) => (comment.id === tempId ? res.data : comment)))
            } else {
                fetchComments()
            }
            onChanged?.()
        } catch (err) {
            logError(err)
            // 길이 제한·이용 제한 같은 서버 사유 우선
            setCommentError(err.response?.data?.message || '댓글을 남기지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setComments((prev) => prev.filter((comment) => comment.id !== tempId))
            setNewComment(commentToSubmit)
        } finally {
            setCommentLoading(false)
        }
    }

    const startCommentEdit = (comment) => {
        setEditingCommentId(comment.id)
        setEditingComment(comment.content)
        setConfirmCommentDeleteId(null)
        setCommentError('')
    }

    const cancelCommentEdit = () => {
        setEditingCommentId(null)
        setEditingComment('')
    }

    const handleUpdateComment = async (commentId) => {
        if (!editingComment.trim()) return

        setCommentActionLoadingId(commentId)
        setCommentError('')
        try {
            const res = await api.put(`${commentsUrl}/${commentId}`, { comment: editingComment.trim() })
            setComments((prev) => prev.map((comment) => (comment.id === commentId ? res.data : comment)))
            cancelCommentEdit()
        } catch (err) {
            logError(err)
            setCommentError(err.response?.data?.message || '댓글을 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setCommentActionLoadingId(null)
        }
    }

    const handleDeleteComment = async (commentId) => {
        setCommentActionLoadingId(commentId)
        setCommentError('')
        try {
            await api.delete(`${commentsUrl}/${commentId}`)
            setComments((prev) => prev.filter((comment) => comment.id !== commentId))
            setConfirmCommentDeleteId(null)
            onChanged?.()
        } catch (err) {
            logError(err)
            setCommentError(err.response?.data?.message || '댓글을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setCommentActionLoadingId(null)
        }
    }

    return (
        <section id="comments" className={`scroll-mt-20 ${className}`} aria-labelledby="comments-title">
            <h2 id="comments-title" className={thread ? 'sr-only' : 'mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text'}>댓글 {count ?? comments.length}</h2>

            {user ? (
                // 여백을 눌러도 입력칸으로
                <form
                    onSubmit={handleAddComment}
                    onFocus={thread ? markPointerFocus : undefined}
                    onClick={(event) => { if (!event.target.closest('button, textarea')) newCommentRef.current?.focus() }}
                    className={thread ? 'flex cursor-text items-start gap-1 border-b border-mb-border py-3' : `${COMPOSER} ${SOFT_GROUP_FOCUS_CLASS} flex cursor-text items-end gap-3`}
                >
                    {thread && <Avatar name={user.username} path={user.avatarPath} size={32} className="mt-0.5" />}
                    <label htmlFor="new-comment" className="sr-only">댓글</label>
                    <textarea
                        ref={newCommentRef}
                        id="new-comment"
                        rows={1}
                        className={thread ? `${THREAD_FIELD} max-h-[min(15rem,40dvh)] min-h-9 flex-1 overflow-y-auto py-[5px] [field-sizing:content]` : NEW_COMMENT_FIELD}
                        placeholder={placeholder}
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        disabled={commentLoading}
                    />
                    <Button type="submit" size="sm" loading={commentLoading} disabled={!thread && !newComment.trim()} className={thread ? 'shrink-0 self-end px-4' : 'shrink-0'}>
                        {commentLoading ? '등록 중' : '등록'}
                    </Button>
                </form>
            ) : (
                <div className={thread ? 'flex flex-wrap items-center justify-between gap-3 border-b border-mb-border py-3' : `${COMPOSER} flex flex-wrap items-center justify-between gap-3`}>
                    <p className="text-sm text-mb-text-2">로그인하면 댓글을 남길 수 있습니다.</p>
                    <Button size={thread ? 'sm' : 'md'} onClick={goLogin} className={thread ? 'ml-auto px-4' : 'ml-auto'}>로그인</Button>
                </div>
            )}

            <ErrorNotice className="mt-3">{commentError}</ErrorNotice>
            {commentsFailed && (
                <div className="mt-3 flex items-center gap-2">
                    <ErrorNotice>댓글을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={fetchComments}>다시 시도</Button>
                </div>
            )}

            {comments.length > 0 ? (
                // 댓글은 타일이 아니라 흰 바탕 + 헤어라인 줄 목록
                <ul className={`divide-y divide-mb-border border-mb-border ${thread ? 'border-b' : 'mt-4 border-y'}`}>
                    {(folded ? comments.slice(0, foldAt) : comments).map((comment, index) => (
                        <CommentItem
                            key={comment.id}
                            comment={comment}
                            user={user}
                            withLikes={withLikes}
                            thread={thread}
                            now={now}
                            tabIndex={foldAt > 0 && index === foldAt ? -1 : undefined}
                            editing={editingCommentId === comment.id}
                            editValue={editingComment}
                            onEditValue={setEditingComment}
                            busy={commentActionLoadingId === comment.id}
                            confirmingDelete={confirmCommentDeleteId === comment.id}
                            onEdit={() => startCommentEdit(comment)}
                            onCancelEdit={cancelCommentEdit}
                            onSave={() => handleUpdateComment(comment.id)}
                            onRequestDelete={() => setConfirmCommentDeleteId(comment.id)}
                            onConfirmDelete={() => handleDeleteComment(comment.id)}
                            onCancelDelete={() => setConfirmCommentDeleteId(null)}
                            onReport={() => setReportingCommentId(comment.id)}
                            onLike={() => handleCommentLike(comment.id)}
                        />
                    ))}
                </ul>
            ) : (
                // 입력 타일 바로 아래라 타일을 하나 더 쌓지 않고 한 줄 안내
                !commentsFailed && <p className={thread ? 'py-8 text-center text-sm text-mb-text-2' : 'mt-4 text-body text-mb-text-2'}>{user ? '아직 댓글이 없습니다. 첫 댓글을 남겨 보세요.' : '아직 댓글이 없습니다.'}</p>
            )}
            {(folded || !commentsLast) && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" onClick={folded ? unfold : loadMoreComments}>댓글 더 보기</Button>
                </div>
            )}
            {reportingCommentId !== null && (
                <ReportDialog targetType={reportType} targetId={reportingCommentId} onClose={() => setReportingCommentId(null)} />
            )}
        </section>
    )
}

// 댓글 한 줄. 수정·삭제(작성자)와 신고(다른 회원)는 작성자 줄 끝 ··· 메뉴로, 삭제 확인은 반응 줄 오른쪽.
// thread는 아바타가 왼쪽 열을 차지하고 이름·글·반응이 오른쪽 한 줄에 맞춰 시작.
// 수정을 마치거나 취소해 누른 단추가 사라지면 초점을 ··· 단추로 복귀
function CommentItem({
    comment, user, withLikes, thread, now, tabIndex, editing, editValue, onEditValue, busy, confirmingDelete,
    onEdit, onCancelEdit, onSave, onRequestDelete, onConfirmDelete, onCancelDelete, onReport, onLike,
}) {
    const menuButtonRef = useRef(null)
    const wasEditingRef = useRef(editing)
    const name = comment.username || WITHDRAWN_NAME
    // 탈퇴 회원 댓글은 이름이 비어 로그인 전 사용자와 같아 보이지 않도록 로그인한 이름이 있을 때만 비교
    const isOwner = Boolean(user?.username) && user.username === comment.username
    const menuItems = comment.pending || editing
        ? []
        : contentMenuItems({ user, isOwner, onEdit, onDelete: onRequestDelete, onReport })
    const showLike = withLikes && !comment.pending

    useEffect(() => {
        const active = document.activeElement
        if (wasEditingRef.current && !editing && (!active || active === document.body)) menuButtonRef.current?.focus()
        wasEditingRef.current = editing
    }, [editing])

    const avatar = (
        <UserLink decorative userId={comment.userId} username={comment.username} className={thread ? 'shrink-0 self-start' : 'shrink-0'}>
            <Avatar name={name} path={comment.avatarPath} size={32} />
        </UserLink>
    )
    const byline = (
        <p className="min-w-0 flex-1 text-sm text-mb-text-2">
            <UserLink userId={comment.userId} username={comment.username} className="mb-hit font-semibold text-mb-text hover:underline">{name}</UserLink>
            {' · '}
            {thread
                ? <time dateTime={comment.createdAt} title={formatDateTime(comment.createdAt)}>{formatRelativeTime(comment.createdAt, now)}</time>
                : formatDateTime(comment.createdAt)}
        </p>
    )
    const body = editing ? (
        <div
            onFocus={thread ? markPointerFocus : undefined}
            className={thread ? 'mt-2 rounded-[12px] border border-mb-outline p-1.5' : `mt-2 ${COMPOSER} ${SOFT_GROUP_FOCUS_CLASS}`}
        >
            <label htmlFor={`edit-comment-${comment.id}`} className="sr-only">댓글 수정</label>
            {/* 크기 조절 손잡이 대신 지원 브라우저에서는 글 길이만큼 늘어남(화면 절반까지) */}
            <textarea
                id={`edit-comment-${comment.id}`}
                autoFocus
                value={editValue}
                onChange={(e) => onEditValue(e.target.value)}
                className={thread ? `${THREAD_FIELD} max-h-[50dvh] min-h-16 py-1.5 [field-sizing:content]` : `${COMPOSER_FIELD} max-h-[50dvh] min-h-24 resize-none [field-sizing:content]`}
            />
            <div className={`flex justify-end ${thread ? 'mt-1 gap-1.5' : 'mt-2 gap-2'}`}>
                <Button variant={thread ? 'ghost' : 'secondary'} size={thread ? 'sm' : 'md'} onClick={onCancelEdit}>취소</Button>
                <Button size={thread ? 'sm' : 'md'} onClick={onSave} loading={busy} disabled={!editValue.trim()} className={thread ? 'px-4' : ''}>
                    {busy ? '저장 중' : '저장'}
                </Button>
            </div>
        </div>
    ) : (
        <>
            <p className={`max-w-[68ch] whitespace-pre-wrap text-body text-mb-text [overflow-wrap:anywhere] ${thread ? 'mt-0.5 leading-[1.55]' : 'mt-2 leading-relaxed'}`}>
                <LinkedText text={comment.content} />
            </p>
            {(showLike || confirmingDelete) && (
                <div className={`-mr-3 flex flex-wrap items-center justify-between gap-2 ${thread ? '-ml-2.5 mt-1' : '-ml-2 mt-2'}`}>
                    {showLike ? (
                        <LikeButton quiet={thread} label="댓글 좋아요" count={comment.likeCount} liked={comment.liked} onClick={onLike} />
                    ) : <span />}
                    {confirmingDelete && (
                        <DeleteConfirm
                            itemLabel="댓글"
                            loading={busy}
                            onConfirm={onConfirmDelete}
                            onCancel={onCancelDelete}
                            returnFocusRef={menuButtonRef}
                        />
                    )}
                </div>
            )}
        </>
    )

    if (thread) {
        return (
            <li id={`comment-${comment.id}`} tabIndex={tabIndex} className="mb-anchor flex scroll-mt-24 gap-3 pb-2 pt-3.5">
                {avatar}
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        {byline}
                        <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-3 -mr-3" />
                    </div>
                    {body}
                </div>
            </li>
        )
    }

    return (
        <li id={`comment-${comment.id}`} tabIndex={tabIndex} className="mb-anchor scroll-mt-24 py-4">
            <div className="flex items-center gap-2">
                {avatar}
                {byline}
                <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-2 -mr-3" />
            </div>
            {body}
        </li>
    )
}
