import { Link } from 'react-router-dom'
import { Avatar, UserLink } from '../ui'
import FollowButton from '../follow/FollowButton'

const count = (value) => value.toLocaleString()

function stats(member) {
    const parts = []
    if (member.recentReviewCount !== null && member.recentReviewCount !== undefined) {
        parts.push(`최근 30일 리뷰 ${count(member.recentReviewCount)}`)
    }
    if (member.matchPercent !== null && member.matchPercent !== undefined) {
        parts.push(`취향 일치 ${member.matchPercent}%`)
    }
    parts.push(`리뷰 ${count(member.reviewCount)}`, `팔로워 ${count(member.followerCount)}`)
    return parts
}

// SEED List 수치: 세로 패딩 12px, 아바타 48px, 아바타와 글 사이 12px. 상호작용은 프로필 링크와 팔로우 둘.
// 행 덮개 링크는 마우스 전용(키보드·화면 낭독기는 이름 링크 하나만). 소개글 미리보기는 이름에 올렸을 때만
export default function MemberRow({ member, self, followed, onFollowChange }) {
    const genres = member.genres.join(', ')
    return (
        <div className="relative flex min-h-[72px] items-center gap-3 px-4 py-3 transition-colors hover:bg-mb-surface-2">
            <Link to={self ? '/profile' : `/users/${member.id}`} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />
            <Avatar name={member.username} path={member.avatarPath} size={48} />
            <div className="min-w-0 flex-1">
                <UserLink userId={member.id} username={member.username} className="relative z-10 inline-block max-w-full truncate align-top text-base font-semibold text-mb-text hover:underline">
                    {member.username}
                </UserLink>
                {/* 넓은 화면은 한 줄. 좁은 화면은 숫자와 이름표가 갈리지 않게 조각 단위로 접고 장르는 다음 줄 */}
                <p className="text-sm text-mb-text-2 sm:truncate">
                    {/* 줄 머리에 오지 않도록 가운뎃점은 앞 조각에 붙임 */}
                    {stats(member).map((part, index, parts) => (
                        <span key={part}>
                            {index > 0 && ' '}
                            <span className="whitespace-nowrap">{index < parts.length - 1 ? `${part} ·` : part}</span>
                        </span>
                    ))}
                    {genres && (
                        <span className="block truncate sm:inline">
                            <span className="hidden sm:inline"> · </span>
                            {genres}
                        </span>
                    )}
                </p>
            </div>
            {self ? (
                <span className="shrink-0 px-3 text-sm font-semibold text-mb-text-2">나</span>
            ) : (
                <FollowButton
                    userId={member.id}
                    username={member.username}
                    followed={followed}
                    onChange={onFollowChange}
                    emphasis="quiet"
                    size="sm"
                    className="relative z-10 shrink-0"
                />
            )}
        </div>
    )
}
