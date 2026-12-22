import { useState } from 'react'
import { Avatar, Button, ErrorNotice } from '../ui'
import { formatDateTime } from '../../utils/formatDate'
import useAvatarChange from './useAvatarChange'
import UsernameChangeDialog from './UsernameChangeDialog'

const AVATAR_SIZE = 64

// 프로필 칸 맨 위 줄. 왼쪽은 사진·사용자 이름·아이디, 오른쪽 끝은 이름 변경·사진 변경 보조 단추. 상자 없이 흰 바탕
export default function ProfileBanner({ username, loginId, avatarPath, operator = false, usernameChangeableAt, onAvatarChanged, onUsernameChanged }) {
    const change = useAvatarChange({ avatarPath, onChanged: onAvatarChanged })
    const [renaming, setRenaming] = useState(false)
    // 화면을 연 시각 기준. 머무는 동안 변경 가능 시각이 지나도 서버가 최종 판단
    const [openedAt] = useState(() => Date.now())
    const locked = Boolean(usernameChangeableAt && new Date(usernameChangeableAt).getTime() > openedAt)

    return (
        <div>
            <div className="flex items-center gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                    <Avatar name={username} path={avatarPath} operator={operator} size={AVATAR_SIZE} />
                    <div className="min-w-0">
                        <p className="truncate text-lg font-bold leading-snug text-mb-text">{username}</p>
                        <p className="mt-0.5 truncate text-sm text-mb-text-2">{loginId ? `아이디 ${loginId}` : '소셜 로그인 계정'}</p>
                        {locked && (
                            <p className="mt-0.5 text-sm text-mb-text-2">{formatDateTime(usernameChangeableAt)}부터 이름 변경 가능</p>
                        )}
                    </div>
                </div>
                {/* 단추 두 개가 휴대폰 폭에서 이름을 가리지 않도록 640px 미만은 세로로 쌓음 */}
                {(!locked || change.enabled) && (
                    <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                        {!locked && (
                            <Button
                                id="profile-username-edit"
                                variant="secondary"
                                size="sm"
                                className="px-4"
                                aria-label="사용자 이름 변경"
                                onClick={() => setRenaming(true)}
                            >
                                이름 변경
                            </Button>
                        )}
                        {change.enabled && (
                            <Button variant="secondary" size="sm" className="px-4" onClick={change.start}>사진 변경</Button>
                        )}
                    </div>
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
