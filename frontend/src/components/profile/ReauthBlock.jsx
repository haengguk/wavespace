import { useEffect, useRef, useState } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import useSocialProviders from '../../hooks/useSocialProviders'
import { logError } from '../../utils/logError'
import { isRateLimited, rateLimitMessage } from '../../utils/rateLimit'
import { startReauth } from '../../utils/reauth'
import { PROVIDER_ORDER, providerLabel } from '../../utils/socialLogin'
import { ProviderMark } from '../auth/SocialMarks'
import { Button, ErrorNotice } from '../ui'

// 비밀번호 없는 계정이 비밀번호 설정·이메일 변경·탈퇴 전에 거치는 본인 확인. 현재 비밀번호 칸 대신 들어감
export default function ReauthBlock({
    section,
    linked,
    confirmed,
    error = '',
    action = '바꾸기',
    doneHint = '10분 안에 저장해 주세요.',
    focusOnMount = false,
}) {
    const providers = useSocialProviders()
    const [busy, setBusy] = useState(null)
    const [startError, setStartError] = useState('')
    const containerRef = useRef(null)

    useEffect(() => {
        if (!focusOnMount || !containerRef.current) return
        containerRef.current.scrollIntoView?.({ block: 'center' })
        containerRef.current.focus({ preventScroll: true })
    }, [focusOnMount])

    // 서버 설정에서 빠진 제공자는 시작할 수 없어 제외. 목록을 모르는 동안은 연결된 것 모두
    const usable = PROVIDER_ORDER.filter((name) => linked.includes(name) && (providers === null || providers.includes(name)))
    const only = usable.length === 1 ? providerLabel(usable[0]) : null

    const start = async (provider) => {
        setBusy(provider)
        setStartError('')
        try {
            await startReauth(provider, section)
        } catch (err) {
            logError('소셜 본인 확인을 시작하지 못했습니다.', err)
            setStartError(isRateLimited(err)
                ? rateLimitMessage(err, '본인 확인')
                : err.response?.data?.message || '본인 확인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusy(null)
        }
    }

    const notice = startError || error

    return (
        <div ref={containerRef} tabIndex={-1} className="rounded-xl bg-mb-surface-2 p-4 focus:outline-none">
            {confirmed ? (
                <p role="status" className="flex items-start gap-3 text-body text-mb-text">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mb-accent-text" aria-hidden="true" />
                    <span>본인 확인을 마쳤습니다. {doneHint}</span>
                </p>
            ) : (
                <>
                    <div className="flex items-start gap-3">
                        <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        <p className="text-body leading-relaxed text-mb-text">
                            {only
                                ? `비밀번호 없이 ${only}로 로그인하는 계정입니다. ${action} 전에 ${only}로 한 번 더 로그인해 주세요.`
                                : `비밀번호 없이 소셜 계정으로 로그인하는 계정입니다. ${action} 전에 연결된 계정으로 한 번 더 로그인해 주세요.`}
                        </p>
                    </div>
                    {usable.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2 sm:pl-8">
                            {usable.map((provider) => (
                                <Button
                                    key={provider}
                                    variant="secondary"
                                    loading={busy === provider}
                                    disabled={busy !== null}
                                    onClick={() => start(provider)}
                                >
                                    {busy !== provider && <ProviderMark provider={provider} size={20} />}
                                    {providerLabel(provider)}로 확인하기
                                </Button>
                            ))}
                        </div>
                    ) : (
                        <p className="mt-2 text-sm text-mb-text-2 sm:pl-8">
                            연결된 소셜 로그인을 현재 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.
                        </p>
                    )}
                    <ErrorNotice className="mt-2 sm:pl-8">{notice}</ErrorNotice>
                </>
            )}
        </div>
    )
}
