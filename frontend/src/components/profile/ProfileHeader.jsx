import { useSyncExternalStore } from 'react'
import { Camera } from 'lucide-react'
import FollowCounts from '../follow/FollowCounts'
import { Avatar, Skeleton, StatTriplet } from '../ui'
import { PROFILE_CONTAINER } from './profileLayout'
import useAvatarChange from './useAvatarChange'

const WIDE_QUERY = '(min-width: 640px)'
const subscribe = (callback) => {
    const query = window.matchMedia(WIDE_QUERY)
    query.addEventListener('change', callback)
    return () => query.removeEventListener('change', callback)
}
const isWide = () => window.matchMedia(WIDE_QUERY).matches

// 아바타는 인라인 크기라 화면 폭을 읽어 바꿈. 좁은 화면에서 이름 줄 폭 확보
const useAvatarSize = () => (useSyncExternalStore(subscribe, isWide, () => true) ? 128 : 88)

// 내비 바로 아래 전폭 흰 띠. 안쪽은 프로필 본문과 같은 폭이라 아래 구역과 좌우 끝선이 맞음
function Band({ children, ...rest }) {
    return (
        <div className="border-b border-mb-border bg-mb-surface" {...rest}>
            <div className={`${PROFILE_CONTAINER} py-10 md:py-14`}>{children}</div>
        </div>
    )
}

// 본인 프로필의 아바타. 사진은 가리지 않고 오른쪽 아래 카메라 배지로 바꿀 수 있음을 알림.
// 아바타나 배지 어디를 눌러도 바로 사진 고르기. 삭제는 프로필 수정에서
function EditableAvatar({ username, avatarPath, size, onChanged }) {
    const change = useAvatarChange({ avatarPath, onChanged, errorAsToast: true })
    if (!change.enabled) return <Avatar name={username} path={avatarPath} size={size} />
    return (
        <div className="shrink-0">
            <button
                type="button"
                onClick={change.pickFile}
                aria-label="프로필 사진 바꾸기"
                className="group relative block rounded-full"
                style={{ width: size, height: size }}
            >
                <Avatar name={username} path={avatarPath} size={size} />
                <span
                    aria-hidden="true"
                    className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-mb-surface text-mb-text ring-2 ring-mb-surface transition-colors group-hover:bg-mb-bg"
                >
                    <Camera className="h-4 w-4" />
                </span>
            </button>
            {change.elements}
        </div>
    )
}

// 왼쪽은 아바타와 이름·소개·팔로우 수 한 덩어리(아바타 높이에 맞춰 가운데 정렬), 오른쪽은 활동 수와 그 아래 전폭 동작 단추.
// 두 덩어리는 본문 폭 양 끝에 맞춤. 통계 열은 칸마다 96px라 칸 수가 달라도 숫자 간격 유지.
// 920px 본문에 4칸이면 이름 칸이 약 300px(112px 칸이면 236px). 가장 긴 라벨 '좋아요한 곡'과 좌우 12px가 들어가는 폭.
// onAvatarChanged가 있으면 본인 프로필로 보고 아바타를 사진 바꾸기 단추로 그림
export default function ProfileHeader({ username, avatarPath, bio, followerCount, followingCount, onOpenFollow, stats, action, onAvatarChanged }) {
    const avatarSize = useAvatarSize()
    return (
        <Band>
            <header className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-5 sm:gap-7">
                    {onAvatarChanged
                        ? <EditableAvatar username={username} avatarPath={avatarPath} size={avatarSize} onChanged={onAvatarChanged} />
                        : <Avatar name={username} path={avatarPath} size={avatarSize} />}
                    <div className="min-w-0">
                        <h1 className="text-headline font-bold leading-tight text-mb-text [overflow-wrap:anywhere] sm:text-display-md">{username}</h1>
                        <p className="mt-1.5 max-w-[52ch] text-body leading-relaxed text-mb-text-2 [overflow-wrap:anywhere]">
                            {bio || '아직 소개글이 없습니다.'}
                        </p>
                        {/* 수 버튼의 44px 눌림 영역 가운데 글자가 소개 바로 아래에 오도록 위로 당김 */}
                        <FollowCounts followerCount={followerCount} followingCount={followingCount} onOpen={onOpenFollow} className="-mb-2.5 -mt-1" />
                    </div>
                </div>

                <div className="w-full shrink-0 lg:w-[calc(var(--stat-cols)*6rem)]" style={{ '--stat-cols': stats.length }}>
                    <StatTriplet items={stats} />
                    <div className="mt-5">{action}</div>
                </div>
            </header>
        </Band>
    )
}

export function ProfileHeaderSkeleton() {
    const avatarSize = useAvatarSize()
    return (
        <Band aria-hidden="true">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 items-center gap-5 sm:gap-7">
                    <Skeleton circle width={avatarSize} height={avatarSize} />
                    <div className="flex-1">
                        <Skeleton height={40} width="45%" />
                        <Skeleton height={20} width="70%" className="mt-2" />
                        <Skeleton height={20} width="40%" className="mt-2" />
                    </div>
                </div>
                <div className="w-full lg:w-[24rem]">
                    <Skeleton height={52} />
                    <Skeleton height={48} borderRadius={8} className="mt-5" />
                </div>
            </div>
        </Band>
    )
}
