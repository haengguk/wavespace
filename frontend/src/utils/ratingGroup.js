// 타임라인에서 한 사람이 하루에 별점만 준 평가 묶음(ratingGroup)의 문구와 주소

const COUNT_TEXT = {
    SONG: (count) => [`${count}곡`, '을'],
    ALBUM: (count) => [`앨범 ${count}장`, '을'],
    ARTIST: (count) => [`아티스트 ${count}명`, '을'],
}
const MIXED_TEXT = (count) => [`${count}개`, '를']

// [수량, 조사]. 종류가 섞인 묶음은 targetType이 없음
export const groupCountText = ({ targetType, count }) => (COUNT_TEXT[targetType] ?? MIXED_TEXT)(count.toLocaleString())

export const groupRatingsUrl = (actorId, date) => `/api/feed/ratings?actorId=${actorId}&date=${date}`
