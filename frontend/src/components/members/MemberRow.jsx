import { Link } from 'react-router-dom'
import FollowButton from '../follow/FollowButton'
import { Avatar, Skeleton, UserLink } from '../ui'
import { ROW_LINE } from '../ui/rowClass'

const count = (value) => value.toLocaleString()
const known = (value) => value !== null && value !== undefined

// 휴대폰은 아바타 | 이름과 숫자·장르 | 팔로우. md부터 이름·소개 | 취향 | 활동 | 팔로우 열로 나뉨
const GRID = 'grid min-h-[72px] grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 py-3 md:grid-cols-[48px_minmax(0,5fr)_minmax(0,3fr)_10.5rem_6rem] md:gap-x-4 lg:gap-x-6'

// 정렬 기준이 된 숫자가 맨 앞. 최근 30일 리뷰는 활발한 순에서만 옴
function activityOf(member, sort) {
    const reviews = `리뷰 ${count(member.reviewCount)}`
    const followers = `팔로워 ${count(member.followerCount)}`
    if (known(member.recentReviewCount)) {
        return [`최근 30일 리뷰 ${count(member.recentReviewCount)}`, `누적 ${count(member.reviewCount)}`, followers]
    }
    return sort === 'followers' ? [followers, reviews] : [reviews, followers]
}

// 행 덮개 링크는 마우스 전용(키보드·화면 낭독기는 이름 링크 하나만). 이름 링크를 늘려 덮지 않는 이유는
// 이름에 올렸을 때 뜨는 프로필 미리보기가 줄 어디서나 열리기 때문
export default function MemberRow({ member, sort, self, followed, onFollowChange }) {
    const genres = member.genres.join(', ')
    const match = known(member.matchPercent) ? `취향 일치 ${member.matchPercent}%` : null
    const activity = activityOf(member, sort)
    const [lead, ...rest] = activity

    return (
        <li className={`${ROW_LINE} ${GRID}`}>
            <Link to={self ? '/profile' : `/users/${member.id}`} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />
            <Avatar name={member.username} path={member.avatarPath} size={48} />
            <div className="min-w-0">
                <UserLink userId={member.id} username={member.username} className="relative z-10 inline-block max-w-full truncate align-top text-base font-semibold text-mb-text hover:underline">
                    {member.username}
                </UserLink>
                {member.bio && <p className="hidden truncate text-sm text-mb-text-2 md:block">{member.bio}</p>}
                {/* 좁은 화면은 활동 한 줄, 취향 한 줄. 숫자가 셋이면 맨 앞(정렬 기준)과 맨 뒤(팔로워)만 */}
                <p className="truncate text-sm text-mb-text-2 md:hidden">
                    {(activity.length > 2 ? [lead, activity.at(-1)] : activity).join(' · ')}
                </p>
                {(match || genres) && <p className="truncate text-sm text-mb-text-2 md:hidden">{[match, genres].filter(Boolean).join(' · ')}</p>}
            </div>
            <div className="hidden min-w-0 text-sm text-mb-text-2 md:block">
                {match && <p className="font-semibold text-mb-text">{match}</p>}
                {genres && <p className="truncate">{genres}</p>}
            </div>
            <div className="hidden text-right text-sm tabular-nums text-mb-text-2 md:block">
                <p className="font-semibold text-mb-text">{lead}</p>
                <p>{rest.join(' · ')}</p>
            </div>
            {self ? (
                // 위아래 팔로우 단추와 같은 크기의 배지
                <span className="inline-flex h-9 min-w-[96px] items-center justify-center rounded-full bg-mb-surface-2 px-3 text-title font-semibold text-mb-text-2 max-md:min-w-[76px]">나</span>
            ) : (
                <FollowButton
                    userId={member.id}
                    username={member.username}
                    avatarPath={member.avatarPath}
                    followed={followed}
                    onChange={onFollowChange}
                    emphasis="quiet"
                    size="sm"
                    className="relative z-10 max-md:min-w-[76px]"
                />
            )}
        </li>
    )
}

export function MemberRowsSkeleton({ count: rows = 8 }) {
    return (
        <div aria-hidden="true" className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: rows }, (_, index) => (
                <div key={index} className={GRID}>
                    <Skeleton circle width={48} height={48} />
                    <div className="min-w-0">
                        <Skeleton height={18} width="35%" />
                        <Skeleton height={14} width="60%" />
                    </div>
                </div>
            ))}
        </div>
    )
}
