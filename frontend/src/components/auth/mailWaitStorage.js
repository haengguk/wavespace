// 인증 메일 다시 보내기 대기 시각(탭 단위). 로그아웃 정리가 첫 화면 묶음에서 쓰므로 훅과 분리해 작게 유지
export const MAIL_WAIT_KEY = 'wavespace_verify_mail_wait_until'

export function clearMailWait() {
    try {
        sessionStorage.removeItem(MAIL_WAIT_KEY)
    } catch {
        // 저장소를 못 쓰면 남은 대기도 없음
    }
}
