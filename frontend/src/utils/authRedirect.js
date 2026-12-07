export const VERIFY_PENDING_PATH = '/verify-email/pending'

// 인증 대기 중에도 열 수 있는 화면. 인증 링크·약관·처리방침 외에는 모두 대기 화면으로 보냄
const PENDING_ALLOWED_PATHS = ['/verify-email', VERIFY_PENDING_PATH, '/terms', '/privacy']

export const isPendingAllowedPath = (pathname) => PENDING_ALLOWED_PATHS.includes(pathname)

// 로그인·가입 직후 갈 곳. 이메일 인증이 먼저이고, 그다음이 온보딩
export const afterLoginPath = (user, next = '/') => {
    if (user?.emailVerificationPending) return VERIFY_PENDING_PATH
    if (user?.onboardingCompleted === false) return '/welcome/1'
    return next
}
