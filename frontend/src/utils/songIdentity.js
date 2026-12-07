// 백엔드 SearchResultDuplicates와 같은 규칙. 대소문자·공백·기호만 무시하고 라이브·리마스터 표기는 다른 곡으로 봄
const NON_WORD = /[^\p{L}\p{N}]+/gu
const ARTIST_SEPARATOR = /[,;/&()[\]{}]|\b(?:feat|ft)\b\.?|\bfeaturing\b|\bwith\b/u

const fold = (text) => (text ?? '').normalize('NFKC').toLowerCase()

export function titleKey(title) {
    return fold(title).replace(NON_WORD, '')
}

// 참여 아티스트의 나열 순서와 구분자 표기가 달라도 같은 키
export function artistKey(artist) {
    const names = fold(artist).split(ARTIST_SEPARATOR)
        .map((part) => (part ?? '').replace(NON_WORD, ''))
        .filter(Boolean)
    return [...new Set(names)].sort().join('|')
}

// 제목을 알 수 없으면 null. 호출자는 이런 곡을 서로 묶지 않음
export function songKey(title, artist) {
    const key = titleKey(title)
    return key ? `${key}\u0000${artistKey(artist)}` : null
}
