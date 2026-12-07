// 운영 콘솔에 요청 URL과 응답 본문이 남지 않도록 개발 모드에서만 기록한다.
export function logError(...args) {
    if (import.meta.env.DEV) console.error(...args)
}
