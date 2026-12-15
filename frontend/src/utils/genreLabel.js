// 화면에 보일 장르 이름. 순위 필터와 같은 이름이 되도록 백엔드 PreferredGenre의 열두 묶음과 같은 표 사용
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

// 열두 묶음 밖 장르의 한글 이름. 표시 전용이라 필터 값·백엔드 표와 무관. 표에 없는 장르는 원래 이름 그대로
const OTHER_NAMES = [
    ['한국 록', ['Korean Rock']],
    ['한국 힙합', ['Korean Hip-Hop']],
    ['한국 포크 팝', ['Korean Folk-Pop']],
    ['국악', ['Korean Classical', 'Korean Trad Song', 'Korean Trad Instrumental', 'Korean Trad Theater']],
    ['트로트', ['Trot', 'Korean Trot']],
    ['팝/록', ['Pop/Rock']],
    ['어덜트 컨템퍼러리', ['Adult Contemporary']],
    ['보컬', ['Vocal']],
    ['홀리데이', ['Holiday']],
    ['크리스마스', ['Christmas', 'Christmas: Classic', 'Christmas: Pop']],
    ['메탈', ['Metal']],
    ['헤비메탈', ['Heavy Metal']],
    // 한글로는 둘 다 '펑크'라 구별되는 이름 사용
    ['펑크 록', ['Punk']],
    ['펑크(Funk)', ['Funk']],
    ['포크 록', ['Folk-Rock']],
    ['블루스 록', ['Blues-Rock']],
    ['프로그레시브 록', ['Prog-Rock/Art Rock']],
    ['로큰롤', ['Rock & Roll']],
    ['소프트 록', ['Soft Rock']],
    ['사이키델릭', ['Psychedelic']],
    ['그런지', ['Grunge']],
    ['뉴웨이브', ['New Wave']],
    ['블루스', ['Blues']],
    ['디스코', ['Disco']],
    ['일렉트로니카', ['Electronica']],
    ['테크노', ['Techno']],
    ['트랜스', ['Trance']],
    ['앰비언트', ['Ambient']],
    ['빅밴드', ['Big Band']],
    ['컨템퍼러리 재즈', ['Contemporary Jazz']],
    ['스무드 재즈', ['Smooth Jazz']],
    ['보컬 재즈', ['Vocal Jazz']],
    ['보사노바', ['Bossa Nova']],
    ['클래식 크로스오버', ['Classical Crossover']],
    ['오페라', ['Opera']],
    ['뮤지컬', ['Musicals']],
    ['TV OST', ['TV Soundtrack']],
    ['연주곡', ['Instrumental']],
    ['뉴에이지', ['New Age']],
    ['이지 리스닝', ['Easy Listening']],
    ['전통 포크', ['Traditional Folk']],
    ['레게', ['Reggae']],
    ['루츠 레게', ['Roots Reggae']],
    ['댄스홀', ['Dancehall', 'Modern Dancehall']],
    ['라틴', ['Latin']],
    ['라틴 팝', ['Pop Latino']],
    ['라틴 어번', ['Urbano latino', 'Latin Urban']],
    ['트로피컬', ['Música tropical', 'Salsa y Tropical']],
    ['멕시코 음악', ['Música Mexicana', 'Regional Mexicano']],
    ['브라질 음악', ['Brazilian']],
    ['월드 뮤직', ['World', 'Worldwide']],
    ['아프로비츠', ['Afrobeats']],
    ['CCM', ['Christian', 'Christian & Gospel']],
    ['가스펠', ['Gospel']],
    ['어린이 음악', ["Children's Music"]],
    ['애니메이션', ['Anime']],
]

const LABELS = new Map([...GROUPS, ...OTHER_NAMES].flatMap(([label, names]) => names.map((name) => [name.toLowerCase(), label])))

export function genreLabel(genre) {
    const name = typeof genre === 'string' ? genre.trim() : ''
    if (!name) return ''
    return LABELS.get(name.toLowerCase()) ?? name
}
