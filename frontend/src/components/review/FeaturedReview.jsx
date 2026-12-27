import { Link } from 'react-router-dom'
import { useCardLink } from '../../hooks/useCardLink'
import useLikeToggle from '../../hooks/useLikeToggle'
import useMediaQuery, { BELOW_MD } from '../../hooks/useMediaQuery'
import useRememberedCover, { NO_COVER } from '../../hooks/useRememberedCover'
import { artistPhotoUrl, hasArtistMedia } from '../../utils/commons'
import { coverAt } from '../../utils/coverUrl'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { reviewExcerpt } from '../../utils/reviewExcerpt'
import { previewTargetOf } from '../../utils/reviewPreview'
import { reviewSubject } from '../../utils/reviewSubject'
import { authorName } from '../../utils/userName'
import ReactionRow from '../content/ReactionRow'
import CoverHead from '../layout/CoverHead'
import { Avatar, Button, OperatorBadge, RatingLine, Skeleton, SubjectArt, SubjectSubline, UserLink } from '../ui'
import HeadPreviewButton from './HeadPreviewButton'

const SHELL = 'mx-auto max-w-[1200px] px-5 pb-7 pt-5 md:px-10 md:pb-12 md:pt-8'
// 좁은 화면은 커버 | 곡 | 재생 한 줄 아래 글, md부터 커버 옆에 곡과 글을 아래로 맞춰 세움
const GRID = 'grid grid-cols-[104px_minmax(0,1fr)_auto] gap-x-4 md:grid-cols-[220px_minmax(0,1fr)] md:grid-rows-[1fr_auto] md:gap-x-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-x-14'
const GRID_TEXT_ONLY = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 md:grid-cols-1'
const COVER_KEY = 'mb-reviews-cover'

// 글이 길수록 작게. 한 편이 첫 화면을 다 차지해 아래 목록이 밀려나지 않도록
const HEADLINE_MAX = 36
function headlineClass(title, long) {
    if (long) return 'text-lead font-semibold leading-[1.6] md:text-stat md:leading-[1.55]'
    const size = title.length > HEADLINE_MAX
        ? 'text-headline-sm md:text-headline lg:text-display-sm'
        : 'text-headline md:text-display-sm lg:text-display-lg'
    return `font-extrabold tracking-[-0.03em] [text-wrap:balance] ${size} leading-[1.26]`
}

// 머리 색과 그림. 사진 없는 아티스트는 리뷰 상세처럼 그림 없이 연회색 머리
function headCoverOf(review) {
    const subject = reviewSubject(review)
    if (subject.kind === 'ARTIST') return hasArtistMedia(review.artistImage) ? artistPhotoUrl(review.artistImage) : null
    return coverAt(subject.cover, 600)
}

// 크게 실을 리뷰를 정하는 동안의 자리. 이동 초점(RouteFocus)이 곧 바뀔 제목을 잡지 않도록 h1은 아직 두지 않음
export function FeaturedReviewSkeleton() {
    const cover = useRememberedCover(COVER_KEY, false, null)
    return (
        <CoverHead cover={cover === NO_COVER ? null : cover} aria-busy="true">
            <div className={SHELL}>
                <div className={`${GRID} opacity-30`}>
                    <div className="aspect-square md:row-span-2"><Skeleton height="100%" borderRadius={10} containerClassName="block h-full leading-none" /></div>
                    <div className="self-center md:self-end"><Skeleton width="60%" height={18} /></div>
                    <div className="col-span-full mt-5 md:col-span-1 md:col-start-2 md:mt-3">
                        <Skeleton width="80%" className="!h-8 md:!h-11" />
                        <Skeleton count={2} containerClassName="mt-4 block" />
                        <Skeleton width={180} height={28} containerClassName="mt-6 block" />
                    </div>
                </div>
            </div>
        </CoverHead>
    )
}

// 리뷰 탐색 맨 위에 크게 싣는 한 편. 색은 리뷰한 곡·앨범의 커버, 글이 가장 크고 곡은 그 위 한 줄.
// 바로 아래 '최신 리뷰' 제목과 겹치지 않도록 화면 제목(h1)은 보조기기용으로만 둠.
// 빈 곳을 누르면 리뷰 상세. 제목 없이 길게 쓴 글은 큰 글씨 대신 읽는 크기로 다섯 줄까지
export default function FeaturedReview({ review, now }) {
    const compact = useMediaQuery(BELOW_MD)
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const [like, toggleLike] = useLikeToggle(`/api/reviews/${review.id}/like`, review)
    const subject = reviewSubject(review)
    const cover = headCoverOf(review)
    useRememberedCover(COVER_KEY, true, cover)
    const target = previewTargetOf(review)
    const { title, body, long } = reviewExcerpt(review)
    const name = authorName(review.username)
    const textOnly = subject.kind === 'ARTIST' && !cover
    const art = <SubjectArt shape={subject.imageShape} name={subject.title} src={cover} photo={subject.photo} priority shadow="mb-cover-lift-head" className="w-full" />
    const preview = target && <HeadPreviewButton target={target} title={subject.title} iconOnly={compact} className={compact ? 'self-center' : ''} />

    return (
        <CoverHead cover={cover}>
            <div className={SHELL}>
                <h1 className="sr-only">리뷰</h1>
                <article onClick={openReview} className={`${textOnly ? GRID_TEXT_ONLY : GRID} cursor-pointer`}>
                    {!textOnly && (
                        <div className="self-center md:row-span-2 md:self-start">
                            {subject.to ? <Link to={subject.to} tabIndex={-1} aria-hidden="true" className="block">{art}</Link> : art}
                        </div>
                    )}

                    <div className="min-w-0 self-center md:flex md:flex-wrap md:items-center md:gap-x-4 md:gap-y-1 md:self-end">
                        <div className="min-w-0 md:flex md:max-w-full md:items-center md:gap-1.5">
                            <p className="line-clamp-2 text-lead font-bold leading-snug text-mb-text [overflow-wrap:anywhere] md:truncate">
                                {subject.to ? <Link to={subject.to} className="rounded hover:underline">{subject.title}</Link> : subject.title}
                            </p>
                            <span aria-hidden="true" className="text-mb-text-2 max-md:hidden">·</span>
                            <SubjectSubline subject={subject} className="truncate text-sm text-mb-text-2 max-md:mt-0.5 md:shrink-0 md:text-body" />
                        </div>
                        <RatingLine value={review.rating} size="sm" className="max-md:mt-1.5" />
                    </div>
                    {compact && preview}

                    <div className={`col-span-full mt-5 min-w-0 md:mt-3 ${textOnly ? '' : 'md:col-span-1 md:col-start-2'}`}>
                        <h2 className={`text-mb-text break-keep [overflow-wrap:anywhere] ${headlineClass(title, long)}`}>
                            <Link to={reviewUrl} className={`rounded hover:underline ${long ? 'line-clamp-5' : 'line-clamp-4'}`}>{title}</Link>
                        </h2>
                        {body && <p className="mt-3 line-clamp-3 max-w-[60ch] text-body leading-[1.7] text-mb-text-2 break-keep [overflow-wrap:anywhere] md:mt-4 md:text-lead md:leading-[1.7]">{body}</p>}

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 md:mt-7">
                            <div className="flex min-w-0 items-center gap-2 text-sm text-mb-text-2 md:gap-2.5 md:text-body">
                                <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full">
                                    <Avatar name={name} path={review.avatarPath} operator={review.operator} size={compact ? 28 : 32} />
                                </UserLink>
                                <span className="mb-hit-box min-w-0 truncate">
                                    <UserLink userId={review.userId} username={review.username} className="mb-hit font-semibold text-mb-text hover:underline">{name}</UserLink>
                                </span>
                                {review.operator && <OperatorBadge />}
                                <time dateTime={review.createdAt} title={formatDateTime(review.createdAt)} className="shrink-0">{formatRelativeTime(review.createdAt, now)}</time>
                                <ReactionRow
                                    url={reviewUrl}
                                    likeCount={like.likeCount}
                                    liked={like.liked}
                                    commentCount={review.commentCount}
                                    onToggleLike={toggleLike}
                                    shareClassName="hidden"
                                    className="ml-0 shrink-0"
                                />
                            </div>
                            {!compact && (
                                <div className="flex shrink-0 gap-2.5">
                                    <Button variant="cover" size="lg" to={reviewUrl}>리뷰 읽기</Button>
                                    {preview}
                                </div>
                            )}
                        </div>
                    </div>
                </article>
            </div>
        </CoverHead>
    )
}
