import { Link } from 'react-router-dom'
import { Heart, ListOrdered, Lock, MessageSquare } from 'lucide-react'
import { Avatar, ExpandableComment, UserLink } from '../ui'
import CoverFan from './CoverFan'

const DESCRIPTION_CLASS = 'mt-1.5 whitespace-pre-wrap text-body leading-relaxed text-mb-text-2 [overflow-wrap:anywhere]'
const DESCRIPTION_CLASS_SM = 'mt-1 whitespace-pre-wrap text-sm leading-relaxed text-mb-text-2 [overflow-wrap:anywhere]'

// 리스트 탐색과 상세 사이드의 카드. 겹친 커버 → 제목 → 설명(더 보기로 펼침) → 작성자 → 좋아요·댓글.
// 제목 링크가 카드 전체를 덮고, 더 보기·작성자·댓글 링크만 그 위층에서 따로 눌림. compact는 사이드용 작은 크기
export default function ListFeedCard({ list, compact = false, headingLevel = 'h2' }) {
    const Heading = headingLevel
    const to = `/lists/${list.id}`

    return (
        <article className={`group relative min-w-0 overflow-hidden ${compact ? 'px-1 py-4' : 'p-4 sm:p-5'}`}>
            <CoverFan covers={list.previewImages} size={compact ? 'sm' : 'md'} />
            <Heading className={`mt-3 font-semibold leading-snug text-mb-text [overflow-wrap:anywhere] ${compact ? 'text-title' : 'text-lead'}`}>
                <Link to={to} className="rounded after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-offset-[-2px]">
                    {list.title}
                </Link>
            </Heading>
            {(list.ranked || list.private) && (
                <p className="mt-1 flex items-center gap-3 text-sm text-mb-text-2">
                    {list.ranked && (
                        <span className="inline-flex items-center gap-1"><ListOrdered className="h-4 w-4" aria-hidden="true" />순위 리스트</span>
                    )}
                    {list.private && (
                        <span className="inline-flex items-center gap-1"><Lock className="h-4 w-4" aria-hidden="true" />비공개</span>
                    )}
                </p>
            )}
            {list.description && (
                <ExpandableComment
                    text={list.description}
                    lines={compact ? 3 : 4}
                    className={compact ? DESCRIPTION_CLASS_SM : DESCRIPTION_CLASS}
                />
            )}

            <div className="relative z-10 mt-3 flex w-fit items-center gap-2">
                <UserLink decorative userId={list.owner.id} username={list.owner.username} className="shrink-0 rounded-full">
                    <Avatar name={list.owner.username} path={list.owner.avatarPath} size={compact ? 28 : 32} />
                </UserLink>
                <UserLink userId={list.owner.id} username={list.owner.username} className="truncate text-title font-semibold text-mb-text hover:underline">
                    {list.owner.username}
                </UserLink>
            </div>

            <div className="mt-2 flex items-center justify-between gap-3 text-sm text-mb-text-2">
                <span className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                        <Heart className="h-4 w-4" aria-hidden="true" />
                        <span className="sr-only">좋아요</span>
                        {list.likeCount}
                    </span>
                    <Link
                        to={`${to}#comments`}
                        aria-label={`댓글 ${list.commentCount}개`}
                        className="relative z-10 inline-flex h-6 items-center gap-1.5 rounded before:absolute before:-inset-x-2 before:-inset-y-2.5 before:content-[''] hover:text-mb-text"
                    >
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
                        {list.commentCount}
                    </Link>
                </span>
                <span>항목 {list.itemCount}개</span>
            </div>
        </article>
    )
}
