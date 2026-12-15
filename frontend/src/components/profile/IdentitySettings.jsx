import { useState } from 'react'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import useSocialProviders from '../../hooks/useSocialProviders'
import { logError } from '../../utils/logError'
import { PROVIDER_ORDER, providerLabel, socialStartUrl } from '../../utils/socialLogin'
import { ProviderMark } from '../auth/SocialMarks'
import { Button, ErrorNotice } from '../ui'
import SettingsSection from './SettingsSection'

// 비밀번호 칸(ProfileSettings)의 제목
const PASSWORD_TITLE_ID = 'settings-password-title'

// 비밀번호 칸으로 화면과 초점을 함께 옮기는 문장 속 링크. 주소는 그대로 두어 저장 전 이탈 확인이 끼어들지 않음
function PasswordSectionLink() {
    const moveTo = (event) => {
        event.preventDefault()
        const heading = document.getElementById(PASSWORD_TITLE_ID)
        if (!heading) return
        heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
        heading.scrollIntoView({ block: 'start' })
    }
    return (
        <a href={`#${PASSWORD_TITLE_ID}`} onClick={moveTo} className="mb-hit whitespace-nowrap font-semibold underline underline-offset-2">
            비밀번호 설정
        </a>
    )
}

// 설정의 "로그인 연결". 연결은 브라우저 이동이라 액세스 토큰을 실을 수 없어 일회용 티켓으로 사용자를 확인
export default function IdentitySettings({ linked, hasPassword, onChanged }) {
    const providers = useSocialProviders()
    const toast = useToast()
    const [busy, setBusy] = useState(null)
    const [error, setError] = useState({ provider: null, text: '' })

    // 서버에 설정된 제공자와, 설정이 빠졌어도 이미 연결된 제공자를 함께 보여 줌
    const visible = PROVIDER_ORDER.filter((name) => linked.includes(name) || providers?.includes(name))
    if (visible.length === 0) return null

    const connect = async (provider) => {
        setBusy(provider)
        setError({ provider: null, text: '' })
        try {
            // 응답이 심은 티켓 쿠키를 시작 요청이 싣고 감
            await api.post('/api/users/me/identities/link-ticket')
            window.location.assign(socialStartUrl(provider, { intent: 'link' }))
        } catch (err) {
            logError('소셜 계정 연결을 시작하지 못했습니다.', err)
            setError({ provider, text: err.response?.data?.message || '연결을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
            setBusy(null)
        }
    }

    const disconnect = async (provider) => {
        setBusy(provider)
        setError({ provider: null, text: '' })
        try {
            await api.delete(`/api/users/me/identities/${provider}`)
            toast(`${providerLabel(provider)} 연결을 해제했습니다.`)
            await onChanged()
        } catch (err) {
            logError('소셜 계정 연결을 해제하지 못했습니다.', err)
            setError({
                provider,
                text: err.response?.status === 409
                    ? <>남는 로그인 방법이 없어 해제할 수 없습니다. 위 <PasswordSectionLink />을 먼저 마쳐 주세요.</>
                    : err.response?.data?.message || '연결을 해제하지 못했습니다. 잠시 후 다시 시도해 주세요.',
            })
        } finally {
            setBusy(null)
        }
    }

    return (
        <SettingsSection
            id="settings-identities"
            title="로그인 연결"
            description={hasPassword
                ? '연결한 계정으로도 로그인할 수 있습니다. 연결을 해제해도 아이디와 비밀번호로는 계속 로그인할 수 있습니다.'
                : '현재는 소셜 계정으로만 로그인합니다. 비밀번호를 설정하면 아이디와 비밀번호로도 로그인할 수 있고, 연결을 해제할 수도 있습니다.'}
        >
            <ul className="divide-y divide-mb-border">
                {visible.map((provider) => {
                    const isLinked = linked.includes(provider)
                    const label = providerLabel(provider)
                    return (
                        <li key={provider} className="py-3 first:pt-0 last:pb-0">
                            <div className="flex items-center gap-3">
                                <ProviderMark provider={provider} size={24} />
                                <div className="min-w-0 flex-1">
                                    <p className="text-title font-semibold">{label}</p>
                                    <p className="text-sm text-mb-text-2">{isLinked ? '연결됨' : '연결 안 됨'}</p>
                                </div>
                                {isLinked ? (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="px-4"
                                        loading={busy === provider}
                                        disabled={busy !== null}
                                        aria-label={`${label} 연결 해제`}
                                        onClick={() => disconnect(provider)}
                                    >
                                        연결 해제
                                    </Button>
                                ) : (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="px-4"
                                        loading={busy === provider}
                                        disabled={busy !== null}
                                        aria-label={`${label} 연결`}
                                        onClick={() => connect(provider)}
                                    >
                                        연결
                                    </Button>
                                )}
                            </div>
                            {error.provider === provider && <ErrorNotice className="mt-2">{error.text}</ErrorNotice>}
                        </li>
                    )
                })}
            </ul>
        </SettingsSection>
    )
}
