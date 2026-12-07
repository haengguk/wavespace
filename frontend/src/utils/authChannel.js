// 탭 사이 로그인·로그아웃 알림. BroadcastChannel이 없는 환경은 탭마다 따로 동작
const CHANNEL_NAME = 'auth'

export const AUTH_EXPIRED_EVENT = 'auth:expired'
// 서버가 이메일 인증 전이라며 요청을 막았을 때. 화면의 사용자 정보를 다시 읽어 대기 화면으로 보냄
export const EMAIL_UNVERIFIED_EVENT = 'auth:email-unverified'

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME)

export const postAuthMessage = (type) => {
    try {
        channel?.postMessage({ type })
    } catch {
        // 닫힌 채널에는 알릴 필요 없음
    }
}

// 다른 탭에서 온 메시지만 전달됨(보낸 탭에는 오지 않음)
export const subscribeAuthMessages = (handler) => {
    if (!channel) return () => {}
    const listener = (event) => handler(event.data?.type)
    channel.addEventListener('message', listener)
    return () => channel.removeEventListener('message', listener)
}
