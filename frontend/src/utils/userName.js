// 서버 User.WITHDRAWN_DISPLAY_NAME과 같은 표기. 익명 작성 기능이 없어 이름이 비면 작성자 행이 사라진 경우뿐
export const WITHDRAWN_NAME = '탈퇴한 사용자'

export const authorName = (username) => username || WITHDRAWN_NAME

// 로그인한 본인이 운영자인지. 남의 글은 응답의 operator 값으로 판단
export const isOperator = (user) => user?.role === 'ADMIN'
