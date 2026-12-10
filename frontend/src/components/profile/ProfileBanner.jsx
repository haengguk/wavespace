import { useState } from 'react'
import { Avatar, Button, ErrorNotice } from '../ui'
import { formatDateTime } from '../../utils/formatDate'
import useAvatarChange from './useAvatarChange'
import UsernameChangeDialog from './UsernameChangeDialog'

const AVATAR_SIZE = 64

// 프로필 수정 맨 위 연회색 띠. 왼쪽은 사진·사용자 이름·아이디, 오른쪽은 사진 변경. 좁은 화면은 단추를 아래로 내림
export default function ProfileBanner({ username, loginId, avatarPath, usernameChangeableAt, onAvatarChanged, onUsernameChanged }) {
    const change = useAvatarChange({ avatarPath, onChanged: onAvatarChanged })
    const [renaming, setRenaming] = useState(false)
    // 화면을 연 시각 기준. 머무는 동안 변경 가능 시각이 지나도 서버가 최종 판단
    const [openedAt] = useState(() => Date.now())
    const locked = Boolean(usernameChangeableAt && new Date(usernameChangeableAt).getTime() > openedAt)

    return (
        <div>
            <div className="flex flex-col gap-4 rounded-xl bg-mb-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex min-w-0 items-center gap-4">
                    <Avatar name={username} path={avatarPath} size={AVATAR_SIZE} />
                    <div className="min-w-0">
                        <p className="truncate text-lg font-bold leading-snug text-mb-text">{username}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-mb-text-2">
                            <span className="truncate">{loginId ?? '소셜 로그인 계정'}</span>
                            <span aria-hidden="true">·</span>
                            {locked ? (
                                <span>{formatDateTime(usernameChangeableAt)}부터 이름 변경 가능</span>
                            ) : (
                                <button
                                    id="profile-username-edit"
                                    type="button"
                                    onClick={() => setRenaming(true)}
                                    className="relative rounded font-semibold text-mb-accent-text before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] hover:underline"
                                >
                                    사용자 이름 변경
                                </button>
                            )}
                        </p>
                    </div>
                </div>
                {change.enabled && (
                    <Button size="sm" className="w-full shrink-0 sm:w-auto" onClick={change.start}>사진 변경</Button>
                )}
            </div>
            <ErrorNotice className="mt-3">{change.error}</ErrorNotice>
            {change.elements}
            {renaming && (
                <UsernameChangeDialog
                    username={username}
                    onChanged={onUsernameChanged}
                    onClose={() => setRenaming(false)}
                />
            )}
        </div>
    )
}
