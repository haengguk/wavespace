const TOO_MANY_REQUESTS = 429

export const isRateLimited = (error) => error?.response?.status === TOO_MANY_REQUESTS

// Retry-After(초)를 "n분 뒤" 같은 말로 바꿈. 헤더가 없거나 이상하면 시간 없이 안내
const waitText = (error) => {
    const seconds = Number(error.response?.headers?.['retry-after'])
    if (!Number.isFinite(seconds) || seconds <= 0) return ''
    if (seconds < 60) return `${Math.ceil(seconds)}초 뒤에`
    return `${Math.ceil(seconds / 60)}분 뒤에`
}

export const rateLimitMessage = (error, action) => {
    const wait = waitText(error)
    return `${action} 시도가 너무 많습니다. ${wait ? `${wait} ` : '잠시 뒤에 '}다시 시도해 주세요.`
}
