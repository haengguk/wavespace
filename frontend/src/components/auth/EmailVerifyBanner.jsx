import { useState } from 'react'
import { Mail, X } from 'lucide-react'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import { hideEmailBanner, isEmailBannerHidden } from '../../utils/emailBannerStore'
import { logError } from '../../utils/logError'
import { isRateLimited, rateLimitMessage } from '../../utils/rateLimit'
import { Button } from '../ui'
import MailWaitStatus from './MailWaitStatus'
import useVerificationMailWait, { MAIL_RATE_LIMITED_TEXT, retryAfterSeconds } from './verificationMailWait'

const WAIT_STATUS_ID = 'email-banner-mail-wait'

// 이메일이 없거나 미인증일 때 로그인 홈·프로필 위에 띄우는 얇은 안내. 닫으면 7일 동안 숨김.
// onRegister가 있으면 설정 링크 대신 그 동작을 실행(이미 프로필 화면일 때 탭 전환용)
export default function EmailVerifyBanner({ email, verified, onRegister, className = '' }) {
    const toast = useToast()
    const [hidden, setHidden] = useState(isEmailBannerHidden)
    const [sending, setSending] = useState(false)
    // 계정 설정의 이메일 칸·인증 대기 화면과 같은 탭 단위 대기를 공유
    const mailWait = useVerificationMailWait()
    const waiting = mailWait.remaining > 0

    if (verified || hidden) return null

    const close = () => {
        hideEmailBanner()
        setHidden(true)
    }

    const resend = async () => {
        if (waiting) return
        setSending(true)
        try {
            await api.post('/api/users/me/email/verification')
            mailWait.start()
            toast('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')
        } catch (error) {
            logError('인증 메일을 다시 보내지 못했습니다.', error)
            // 429에 Retry-After가 있으면 그만큼 보내기를 막고 남은 시간은 띠 안에 표시
            const seconds = isRateLimited(error) ? retryAfterSeconds(error) : 0
            if (seconds) mailWait.start(seconds)
            const message = seconds
                ? MAIL_RATE_LIMITED_TEXT
                : isRateLimited(error)
                    ? rateLimitMessage(error, '인증 메일 요청')
                    : error.response?.data?.message || '인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
            toast(message, { tone: 'error' })
        } finally {
            setSending(false)
        }
    }

    // 휴대폰은 단추를 문구 아래 줄에 같은 왼쪽 선으로, sm부터 한 줄. 닫기는 어느 폭에서나 오른쪽 위에 고정
    return (
        <div className={`relative flex items-start gap-x-3 mb-tile py-1 pl-4 pr-1 sm:pr-[52px] ${className}`}>
            <Mail className="mt-3 h-5 w-5 shrink-0 text-mb-accent-text" aria-hidden="true" />
            <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 sm:flex-nowrap">
                <p className="pb-0.5 pr-12 pt-3 text-body leading-snug text-mb-text sm:py-[11px] sm:pr-0">
                    {email
                        ? '이메일을 인증하면 비밀번호를 잊어도 다시 설정할 수 있습니다.'
                        : '이메일을 등록하면 비밀번호를 잊어도 다시 설정할 수 있습니다.'}
                </p>
                <div className={email ? '-ml-3 flex flex-wrap items-center sm:shrink-0 sm:flex-row-reverse sm:flex-nowrap' : 'flex pb-2.5 pt-2 sm:shrink-0 sm:py-0'}>
                    {email ? (
                        <>
                            <Button
                                variant="ghost"
                                size="sm"
                                loading={sending}
                                disabled={waiting}
                                onClick={resend}
                                aria-describedby={waiting ? WAIT_STATUS_ID : undefined}
                            >
                                다시 보내기
                            </Button>
                            <MailWaitStatus id={WAIT_STATUS_ID} remaining={mailWait.remaining} total={mailWait.total} className="pl-3 max-[367px]:pb-2" />
                        </>
                    ) : onRegister ? (
                        <Button variant="secondary" size="sm" className="px-4" onClick={onRegister}>이메일 등록</Button>
                    ) : (
                        <Button variant="secondary" size="sm" className="px-4" to="/profile/edit" state={{ focus: 'email' }}>이메일 등록</Button>
                    )}
                </div>
            </div>
            <button
                type="button"
                onClick={close}
                aria-label="안내 닫기, 7일 동안 다시 보지 않음"
                className="absolute right-1 top-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
            >
                <X className="h-5 w-5" aria-hidden="true" />
            </button>
        </div>
    )
}
