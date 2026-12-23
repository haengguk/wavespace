import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Camera, Settings } from 'lucide-react'
import CoverHead from '../layout/CoverHead'
import { Avatar, OperatorBadge, OverflowMenu, RollingNumber } from '../ui'
import { PROFILE_CONTAINER } from './profileLayout'
import useAvatarChange from './useAvatarChange'

const WIDE_QUERY = '(min-width: 768px)'
const subscribe = (callback) => {
    const query = window.matchMedia(WIDE_QUERY)
    query.addEventListener('change', callback)
    return () => query.removeEventListener('change', callback)
}
const isWide = () => window.matchMedia(WIDE_QUERY).matches

// 아바타는 인라인 크기라 화면 폭을 읽어 바꿈. 좁은 화면에서 이름 줄 폭 확보
const useAvatarSize = () => (useSyncExternalStore(subscribe, isWide, () => true) ? 96 : 72)

const HEAD = `${PROFILE_CONTAINER} flex flex-col gap-6 py-8 md:flex-row md:items-center md:justify-between md:gap-10 md:py-12`
const IDENTITY = 'flex min-w-0 items-center gap-5 sm:gap-7'

// 본인 프로필의 아바타. 사진은 가리지 않고 오른쪽 아래 카메라 배지로 바꿀 수 있음을 알림.
// 아바타나 배지 어디를 눌러도 바로 사진 고르기. 삭제는 계정 설정에서
// 배지 둘레는 머리 색으로 도려낸 것처럼 보이게(SEED AvatarBadge)
function EditableAvatar({ username, avatarPath, operator, size, onChanged }) {
    const change = useAvatarChange({ avatarPath, onChanged, errorAsToast: true })
    if (!change.enabled) return <Avatar name={username} path={avatarPath} operator={operator} size={size} />
    return (
        <>
            <button
                type="button"
                onClick={change.pickFile}
                aria-label="프로필 사진 바꾸기"
                className="relative block rounded-full"
                style={{ width: size, height: size }}
            >
                <Avatar name={username} path={avatarPath} operator={operator} size={size} />
                <span
                    aria-hidden="true"
                    className="mb-head-btn absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-mb-head-btn text-mb-head-btn-ink ring-[3px] ring-[color:var(--mb-cover)] md:h-8 md:w-8"
                >
                    <Camera className="h-3.5 w-3.5 md:h-4 md:w-4" />
                </span>
            </button>
            {change.elements}
        </>
    )
}

// 이름 아래 한 줄. 항목마다 '라벨 숫자'. 휴대폰 폭에서도 한 줄이 되도록 리뷰·팔로워·팔로잉만 두고 나머지 개수는 탭 라벨이 맡음
const STAT_CLASS = "group relative flex items-baseline gap-1.5 rounded text-sm leading-5 before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']"

function StatText({ item }) {
    return (
        <>
            <span className="text-mb-on-cover-2 group-hover:text-mb-on-cover group-hover:underline">{item.label}</span>
            <span className="font-semibold tabular-nums text-mb-on-cover md:text-body md:leading-5">
                {item.value == null ? '—' : <RollingNumber value={item.value} />}
            </span>
        </>
    )
}

function HeadStats({ stats, className = '' }) {
    return (
        <ul className={`flex flex-wrap gap-x-4 gap-y-1 max-[359px]:gap-x-3 md:gap-x-5 ${className}`}>
            {stats.map((item) => (
                <li key={item.key}>
                    {item.to ? (
                        <Link to={item.to} className={STAT_CLASS}><StatText item={item} /></Link>
                    ) : (
                        <button type="button" onClick={item.onClick} className={STAT_CLASS}><StatText item={item} /></button>
                    )}
                </li>
            ))}
        </ul>
    )
}

// 프로필 머리. 색은 첫 최애의 커버(없으면 연회색)에서 옴.
// stats: [{ key, label, value, onClick | to }]. to가 있으면 다른 화면으로 가는 링크, 값을 모르면 '—'
// settings(OverflowMenu 항목)는 본인 프로필의 이름 옆 톱니바퀴, action은 남의 프로필의 팔로우 단추
// onAvatarChanged가 있으면 본인 프로필로 보고 아바타를 사진 바꾸기 단추로 그림
export default function ProfileHeader({ cover, username, avatarPath, operator = false, bio, stats = [], settings = [], action, onAvatarChanged }) {
    const avatarSize = useAvatarSize()
    return (
        <CoverHead cover={cover} aria-label={`${username} 프로필`}>
            <header className={HEAD}>
                <div className={IDENTITY}>
                    <div className="shrink-0">
                        {onAvatarChanged
                            ? <EditableAvatar username={username} avatarPath={avatarPath} operator={operator} size={avatarSize} onChanged={onAvatarChanged} />
                            : <Avatar name={username} path={avatarPath} operator={operator} size={avatarSize} />}
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="min-w-0 text-stat font-bold leading-tight tracking-[-0.02em] text-mb-on-cover [overflow-wrap:anywhere] md:text-headline">{username}</h1>
                            {operator && <OperatorBadge onCover />}
                            <OverflowMenu items={settings} icon={Settings} label="설정 메뉴" tone="coverPlain" align="left" className="-my-1" />
                        </div>
                        {bio && <p className="mt-1 max-w-[60ch] text-body leading-normal text-mb-on-cover-2 [overflow-wrap:anywhere]">{bio}</p>}
                        {stats.length > 0 && <HeadStats stats={stats} className={bio ? 'mt-3' : 'mt-2'} />}
                    </div>
                </div>
                {action && <div className="flex shrink-0 gap-2">{action}</div>}
            </header>
        </CoverHead>
    )
}

export function ProfileHeaderSkeleton({ cover }) {
    const avatarSize = useAvatarSize()
    const bar = 'rounded-md bg-mb-on-cover-hover'
    return (
        <CoverHead cover={cover} aria-hidden="true">
            <div className={HEAD}>
                <div className={IDENTITY}>
                    <div className="shrink-0 rounded-full bg-mb-on-cover-hover" style={{ width: avatarSize, height: avatarSize }} />
                    <div>
                        <div className={`h-7 w-32 md:h-8 md:w-44 ${bar}`} />
                        <div className={`mt-3 h-4 w-44 max-w-full md:w-56 ${bar}`} />
                    </div>
                </div>
            </div>
        </CoverHead>
    )
}
