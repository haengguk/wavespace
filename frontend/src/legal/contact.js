// 푸터·로그인 화면처럼 모든 방문자가 받는 화면이 쓰는 연락처. 처리방침에만 실리는 운영자 정보(operator.js)가 첫 JS에 섞이지 않도록 분리
export const CONTACT_EMAIL = 'guddnrb14@naver.com'
export const RIGHTS_CONTACT_EMAIL = 'guddnrb14@naver.com'

export const PLACEHOLDER = '[입력 필요]'

export const operatorValue = (value, label) => (value ? value : `${PLACEHOLDER} ${label}`)
