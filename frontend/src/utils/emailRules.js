// 서버(@EmailFormat)와 같은 길이 제한. 형식은 느슨하게만 거르고 최종 판단은 서버와 인증 메일이 맡음
export const EMAIL_HINT = '메일을 받을 수 있는 주소를 입력해 주세요.'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_MAX = 254

// 통과하면 빈 문자열, 아니면 안내 문구
export const validateEmail = (value) => {
    const email = value.trim()
    if (!email) return '이메일을 입력해 주세요.'
    if (email.length > EMAIL_MAX || !EMAIL_PATTERN.test(email)) return '올바른 이메일 주소를 입력해 주세요.'
    return ''
}
