// 서버(@LoginIdFormat, @UsernameFormat, @PasswordFormat)와 같은 규칙. 새로 정할 때만 검사하고 기존 값은 그대로 인정
export const LOGIN_ID_HINT = '4~30자의 영문 소문자, 숫자, 밑줄(_)만 사용할 수 있습니다.'
export const USERNAME_HINT = '2~20자의 한글, 영문, 숫자, 밑줄(_)만 사용할 수 있습니다.'
export const PASSWORD_HINT = '8~72자로 입력해 주세요.'

const LOGIN_ID_PATTERN = /^[a-z0-9_]{4,30}$/
const USERNAME_PATTERN = /^[가-힣A-Za-z0-9_]{2,20}$/
const PASSWORD_MIN = 8
const PASSWORD_MAX = 72
// bcrypt가 앞 72바이트만 읽으므로 서버도 바이트 길이를 제한
const PASSWORD_MAX_BYTES = 72

// 통과하면 빈 문자열, 아니면 안내 문구
export const validateLoginId = (value) => {
    if (!value) return '아이디를 입력해 주세요.'
    return LOGIN_ID_PATTERN.test(value) ? '' : `아이디는 ${LOGIN_ID_HINT}`
}

export const validateUsername = (value) => {
    if (!value) return '사용자 이름을 입력해 주세요.'
    return USERNAME_PATTERN.test(value) ? '' : `사용자 이름은 ${USERNAME_HINT}`
}

// 대문자는 거절 대신 소문자로 받아 줌. 공백은 형식 오류로 알리도록 남김
export const normalizeLoginId = (value) => value.toLowerCase()

export const validatePassword = (value) => {
    if (!value) return '비밀번호를 입력해 주세요.'
    const length = Array.from(value).length
    if (length < PASSWORD_MIN || length > PASSWORD_MAX) {
        return `비밀번호는 ${PASSWORD_HINT}`
    }
    if (new TextEncoder().encode(value).length > PASSWORD_MAX_BYTES) {
        return '비밀번호가 너무 깁니다. 영문·숫자는 72자, 한글은 24자까지 사용할 수 있습니다.'
    }
    return ''
}
