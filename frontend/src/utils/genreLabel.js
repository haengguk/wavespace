// 화면에 보일 장르 이름. 순위 필터와 같은 이름이 되도록 백엔드 PreferredGenre의 열두 묶음과 같은 표 사용. 묶음 밖 장르는 원래 이름 그대로
const GROUPS = [
    ['K-Pop', ['K-Pop', '케이팝']],
    ['팝', ['Pop', '팝']],
    ['힙합/랩', ['Hip-Hop/Rap', 'Hip-Hop', 'Rap', '힙합/랩']],
    ['R&B/소울', ['R&B/Soul', 'Soul', 'R&B/소울', '소울']],
    ['록', ['Rock', 'Hard Rock', '록', '하드 록']],
    ['얼터너티브/인디', ['Alternative', 'Indie Rock', 'Indie Pop', 'Korean Indie', '얼터너티브', '인디']],
    ['일렉트로닉/댄스', ['Electronic', 'Dance', 'House', '일렉트로닉', '댄스']],
    ['발라드', ['Ballad', '발라드']],
    ['재즈', ['Jazz', '재즈']],
    ['클래식', ['Classical', '클래식']],
    ['OST', ['Soundtrack', 'Original Score', 'OST', '사운드트랙']],
    ['포크/어쿠스틱', ['Folk', 'Singer/Songwriter', 'Country', '포크', '싱어송라이터', '컨트리']],
]

const LABELS = new Map(GROUPS.flatMap(([label, names]) => names.map((name) => [name.toLowerCase(), label])))

export function genreLabel(genre) {
    const name = typeof genre === 'string' ? genre.trim() : ''
    if (!name) return ''
    return LABELS.get(name.toLowerCase()) ?? name
}
