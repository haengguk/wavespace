// Spotify·YouTube Music의 곡 번호는 알 수 없어 '아티스트 제목' 검색 결과로 연결. 검색어가 비면 링크를 만들지 않도록 null
const queryOf = (artist, title) => [artist, title].map((part) => part?.trim()).filter(Boolean).join(' ')

export const musicSearchLinks = (artist, title) => {
    const query = encodeURIComponent(queryOf(artist, title))
    if (!query) return []
    return [
        { key: 'spotify', name: 'Spotify', href: `https://open.spotify.com/search/${query}` },
        { key: 'youtube-music', name: 'YouTube Music', href: `https://music.youtube.com/search?q=${query}` },
    ]
}
