// 비로그인이 평가하려다 로그인 화면에 다녀오는 동안 이어 갈 별점.
// 앱 안의 이동은 기록의 state로, 소셜 로그인처럼 페이지를 떠나는 길은 돌아올 주소의 쿼리로 전달
const QUERY = 'rate'

const toRating = (value) => {
    const rating = Number(value)
    return rating >= 0.5 && rating <= 5 && Number.isInteger(rating * 2) ? rating : 0
}

// 로그인 화면에 넘길 state. subject는 안내 줄에 보일 대상({ title, cover } 또는 { title, photo, shape: 'round' }).
// rating이 0이면 별점 없이 평가 창만 이어서 엶
export const rateLoginState = (location, subject, rating = 0) => ({ from: location, resume: { ...subject, rating } })

export const returnState = (from, resume) => ({ ...from?.state, resumeRating: resume.rating })

export function returnPath(path, resume) {
    const url = new URL(path, window.location.origin)
    url.searchParams.set(QUERY, String(resume.rating))
    return url.pathname + url.search + url.hash
}

// 이어 갈 평가가 없으면 null, 별점 없이 창만 열면 0
export function readResume({ state, search }) {
    if (state?.resumeRating != null) return toRating(state.resumeRating)
    const value = new URLSearchParams(search).get(QUERY)
    return value === null ? null : toRating(value)
}

// 새로고침이나 뒤로 가기로 창이 다시 열리지 않도록 이어 갈 값을 뺀 위치
export function withoutResume({ pathname, search, hash, state }) {
    const params = new URLSearchParams(search)
    params.delete(QUERY)
    const rest = { ...state }
    delete rest.resumeRating
    return { to: { pathname, search: params.toString(), hash }, state: rest }
}
