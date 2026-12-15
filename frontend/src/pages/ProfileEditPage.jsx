import { useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import ProfileSettings from '../components/profile/ProfileSettings'
import { BackButton, EmptyState, Skeleton } from '../components/ui'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { logError } from '../utils/logError'
import { clearReauthSection, readReauthSection, reauthResultOf } from '../utils/reauth'
import { linkErrorMessage, providerLabel } from '../utils/socialLogin'

// 들어올 때 state.focus로 받은 칸에 바로 포커스. 이메일 등록 안내에서 오면 이메일 칸
const FOCUS_TARGETS = { bio: 'profile-bio', email: 'profile-email-edit', username: 'profile-username-edit' }

const toAccount = (data) => ({
    bio: data.bio || '',
    username: data.username || '',
    avatarPath: data.avatarPath || null,
    loginId: data.loginId || null,
    usernameChangeableAt: data.usernameChangeableAt || null,
    email: data.email || null,
    emailVerified: Boolean(data.emailVerified),
    hasPassword: data.hasPassword !== false,
    linkedProviders: data.linkedProviders || [],
})

export default function ProfileEditPage() {
    useDocumentTitle('계정 설정')
    const location = useLocation()
    const [searchParams, setSearchParams] = useSearchParams()
    const toast = useToast()
    const [account, setAccount] = useState(null)
    const [loadError, setLoadError] = useState(false)
    const linkResultHandled = useRef(false)
    // 소셜 본인 확인에서 돌아온 결과와 떠나기 전 칸. 주소에서 지운 뒤에도 이 화면에 머무는 동안 유지
    const [reauthReturn] = useState(() => {
        const result = reauthResultOf(searchParams.get('reauth'))
        return result ? { result, section: readReauthSection() } : null
    })
    const focusTarget = FOCUS_TARGETS[location.state?.focus]

    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let active = true
        api.get('/api/users/me')
            .then((response) => {
                if (active) setAccount(toAccount(response.data))
            })
            .catch((error) => {
                logError('내 정보를 불러오지 못했습니다.', error)
                if (active) setLoadError(true)
            })
        return () => {
            active = false
        }
    }, [attempt])

    const retry = () => {
        setLoadError(false)
        setAttempt((count) => count + 1)
    }

    // 이메일이나 로그인 연결을 바꾼 뒤 서버 값을 다시 읽음. 실패해도 화면은 그대로 둠
    const refreshAccount = async () => {
        try {
            const response = await api.get('/api/users/me')
            setAccount((current) => ({ ...toAccount(response.data), bio: current?.bio ?? '' }))
        } catch (error) {
            logError('계정 정보를 다시 불러오지 못했습니다.', error)
        }
    }

    // 소셜 계정 연결 결과 안내는 한 번만 띄우고 주소에서 지움. 새로고침해도 다시 뜨지 않음
    useEffect(() => {
        const linked = searchParams.get('linked')
        const linkError = searchParams.get('linkError')
        if (linkResultHandled.current || (!linked && !linkError)) return
        linkResultHandled.current = true
        toast(linked ? `${providerLabel(linked)} 계정을 연결했습니다.` : linkErrorMessage(linkError))
        const rest = new URLSearchParams(searchParams)
        ;['linked', 'linkError'].forEach((key) => rest.delete(key))
        setSearchParams(rest, { replace: true })
    }, [searchParams, setSearchParams, toast])

    useEffect(() => {
        if (!searchParams.has('reauth')) return
        clearReauthSection()
        const rest = new URLSearchParams(searchParams)
        rest.delete('reauth')
        setSearchParams(rest, { replace: true })
    }, [searchParams, setSearchParams])

    const loaded = Boolean(account)
    useEffect(() => {
        if (loaded && focusTarget) document.getElementById(focusTarget)?.focus()
    }, [loaded, focusTarget])

    return (
        <div className="mx-auto max-w-[920px] px-5 pb-16 pt-6 md:px-10">
            {/* 제목 아래 선은 머리가 가짐. 불러오기 오류 화면에서도 같은 자리에 남도록 첫 칸은 위 선 없음 */}
            <header className="border-b border-mb-border pb-8">
                <BackButton to="/profile" label="내 프로필" />
                <h1 className="mt-2 text-headline font-bold leading-tight text-mb-text">계정 설정</h1>
            </header>

            <div>
                {loadError ? (
                    <EmptyState
                        role="alert"
                        className="mt-8"
                        title="내 정보를 불러오지 못했습니다"
                        description="네트워크 상태를 확인하고 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={retry}
                    />
                ) : !account ? (
                    // 칸 줄 두 개 자리. 왼쪽 제목, 오른쪽 입력
                    <div aria-busy="true">
                        {[0, 1].map((row) => (
                            <div key={row} className="grid grid-cols-1 gap-x-12 gap-y-5 border-t border-mb-border py-8 first:border-t-0 md:grid-cols-[220px_minmax(0,1fr)] md:py-10">
                                <Skeleton height={20} width={96} borderRadius={6} />
                                <Skeleton height={row === 0 ? 200 : 160} borderRadius={12} />
                            </div>
                        ))}
                    </div>
                ) : (
                    <ProfileSettings
                        bio={account.bio}
                        username={account.username}
                        avatarPath={account.avatarPath}
                        loginId={account.loginId}
                        usernameChangeableAt={account.usernameChangeableAt}
                        email={account.email}
                        emailVerified={account.emailVerified}
                        hasPassword={account.hasPassword}
                        linkedProviders={account.linkedProviders}
                        onSaved={(bio) => setAccount((current) => ({ ...current, bio }))}
                        onAvatarChanged={(avatarPath) => setAccount((current) => ({ ...current, avatarPath }))}
                        onUsernameChanged={(data) => setAccount((current) => ({
                            ...current,
                            username: data.username,
                            usernameChangeableAt: data.usernameChangeableAt || null,
                        }))}
                        onEmailChanged={refreshAccount}
                        onAccountChanged={refreshAccount}
                        reauthReturn={reauthReturn}
                    />
                )}
            </div>
        </div>
    )
}
