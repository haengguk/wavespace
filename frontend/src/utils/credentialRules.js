// 서버(@LoginIdFormat, @UsernameFormat, @PasswordFormat)와 같은 규칙. 새로 정할 때만 검사하고 기존 값은 그대로 인정
export const LOGIN_ID_HINT = '4~30자의 영문 소문자, 숫자, 밑줄(_)만 사용할 수 있습니다.'
export const USERNAME_HINT = '2~20자의 한글, 영문, 숫자, 밑줄(_)만 사용할 수 있습니다.'
export const PASSWORD_HINT = '8~72자로 입력해 주세요.'
export const ADMIN_PASSWORD_HINT = '15~72자로 입력해 주세요.'

const LOGIN_ID_PATTERN = /^[a-z0-9_]{4,30}$/
const LOGIN_ID_OTHER_CHAR = /[^a-z0-9_]/
const USERNAME_PATTERN = /^[가-힣A-Za-z0-9_]{2,20}$/
const USERNAME_OTHER_CHAR = /[^가-힣A-Za-z0-9_]/
const PASSWORD_MIN = 8
const ADMIN_PASSWORD_MIN = 15
const PASSWORD_MAX = 72
// bcrypt가 앞 72바이트만 읽으므로 서버도 바이트 길이를 제한
const PASSWORD_MAX_BYTES = 72

// 통과하면 빈 문자열, 아니면 오류 문구. 기본은 규칙 전체를 담은 문장이고,
// hintVisible이면 칸 옆에 늘 보이는 규칙 안내(*_HINT)를 되풀이하지 않고 어긋난 점만 알림
export const validateLoginId = (value, { hintVisible = false } = {}) => {
    if (!value) return '아이디를 입력해 주세요.'
    if (LOGIN_ID_PATTERN.test(value)) return ''
    if (!hintVisible) return `아이디는 ${LOGIN_ID_HINT}`
    if (LOGIN_ID_OTHER_CHAR.test(value)) return '아이디에 쓸 수 없는 문자나 공백이 있습니다.'
    return value.length < 4 ? '아이디를 4자 이상 입력해 주세요.' : '아이디는 30자까지 사용할 수 있습니다.'
}

// 사용자 이름 칸(UsernameField)은 규칙 안내가 늘 보이므로 어긋난 점만 알리는 문구뿐임
export const validateUsername = (value) => {
    if (!value) return '사용자 이름을 입력해 주세요.'
    if (USERNAME_PATTERN.test(value)) return ''
    if (USERNAME_OTHER_CHAR.test(value)) return '사용자 이름에 쓸 수 없는 문자나 공백이 있습니다.'
    return value.length < 2 ? '사용자 이름을 2자 이상 입력해 주세요.' : '사용자 이름은 20자까지 사용할 수 있습니다.'
}

// 대문자는 거절 대신 소문자로 받아 줌. 공백은 형식 오류로 알리도록 남김
export const normalizeLoginId = (value) => value.toLowerCase()

export const validatePassword = (value, { hintVisible = false, admin = false } = {}) => {
    const min = admin ? ADMIN_PASSWORD_MIN : PASSWORD_MIN
    if (!value) return '비밀번호를 입력해 주세요.'
    const length = Array.from(value).length
    if (length < min || length > PASSWORD_MAX) {
        if (!hintVisible) return `비밀번호는 ${admin ? ADMIN_PASSWORD_HINT : PASSWORD_HINT}`
        return length < min ? `비밀번호를 ${min}자 이상 입력해 주세요.` : `비밀번호는 ${PASSWORD_MAX}자까지 사용할 수 있습니다.`
    }
    if (new TextEncoder().encode(value).length > PASSWORD_MAX_BYTES) {
        return '비밀번호가 너무 깁니다. 영문·숫자는 72자, 한글은 24자까지 사용할 수 있습니다.'
    }
    return ''
}
