import { waitText } from './verificationMailWait'

// 인증 메일을 다시 보낼 수 있을 때까지 남은 시간. 초 단위 글자는 낭독에서 빼고 대기가 시작될 때의 문구만 한 번 읽힘.
// 알림 영역은 내용이 바뀌기 전부터 있어야 읽히므로 대기가 없어도 빈 채로 유지
export default function MailWaitStatus({ id, remaining, total, className = 'mt-2' }) {
    const waiting = remaining > 0
    return (
        <p id={id} role="status" className={waiting ? `${className} text-sm text-mb-text-2` : ''}>
            {waiting && (
                <>
                    <span aria-hidden="true">{waitText(remaining)}</span>
                    <span className="sr-only">{waitText(total)}</span>
                </>
            )}
        </p>
    )
}
