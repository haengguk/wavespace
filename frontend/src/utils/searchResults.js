import { songKey } from './songIdentity'

export const MAX_SONGS = 6
const MAX_ARTISTS = 3

const fromInternal = (song) => ({
    key: `s${song.id}`,
    itunesId: song.itunesTrackId ? String(song.itunesTrackId) : null,
    to: `/songs/${song.itunesTrackId || song.id}`,
    cover: song.imageUrl,
    title: song.title,
    artist: song.artist,
    reviewCount: song.reviewCount ?? 0,
    raw: song,
})

const fromItunes = (track) => {
    const itunesId = String(track.itunesTrackId || track.trackId)
    return {
        key: `t${track.trackId}`,
        itunesId,
        to: `/songs/${itunesId}`,
        state: { track },
        cover: track.artworkUrl100,
        title: track.trackName,
        artist: track.artistName,
        raw: track,
    }
}

const fromAlbum = (album) => {
    const year = album.releaseDate ? new Date(album.releaseDate).getFullYear() : null
    return {
        key: `c${album.collectionId}`,
        itunesId: String(album.collectionId),
        to: `/albums/${album.collectionId}`,
        cover: album.artworkUrl100,
        title: album.collectionName,
        sub: [album.artistName, year].filter(Boolean).join(' · '),
        raw: album,
    }
}

// 같은 곡이면 리뷰가 많은 쪽을 처음 나온 자리에 남김. 제목을 알 수 없는 곡은 묶지 않음
export function dedupeSongs(songs) {
    const byKey = new Map()
    const result = []
    for (const song of songs) {
        const key = songKey(song.title, song.artist)
        if (key === null) {
            result.push(song)
            continue
        }
        const index = byKey.get(key)
        if (index === undefined) {
            byKey.set(key, result.length)
            result.push(song)
        } else if ((song.reviewCount ?? 0) > (result[index].reviewCount ?? 0)) {
            result[index] = song
        }
    }
    return result
}

// iTunes 검색 맨 앞 곡에 lead 표시. 겹치는 iTunes 곡이 빠지고 내부 곡이 남았으면 그 곡에 붙여 iTunes 순서 유지
function markLead(songs, track) {
    if (!track) return songs
    const first = fromItunes(track)
    const key = songKey(first.title, first.artist)
    const lead = songs.find((song) => song.itunesId === first.itunesId)
        ?? songs.find((song) => key !== null && songKey(song.title, song.artist) === key)
    return songs.map((song) => (song === lead ? { ...song, lead: true } : song))
}

// 리뷰가 쌓인 내부 DB 곡을 앞에 둠. iTunes 곡은 같은 ID이거나 제목·아티스트가 같은 내부 곡이 있으면 제외
export function mergeSearchResults(query, internal, itunes, albums, people, lists) {
    const own = dedupeSongs(internal.map(fromInternal))
    const knownIds = new Set(own.map((song) => song.itunesId).filter(Boolean))
    const knownKeys = new Set(own.map((song) => songKey(song.title, song.artist)).filter(Boolean))
    const fresh = itunes.map(fromItunes).filter((song) =>
        !knownIds.has(song.itunesId) && !knownKeys.has(songKey(song.title, song.artist)))
    const merged = markLead([...own, ...fresh], itunes[0])
    const artists = [...new Set(merged.slice(0, MAX_SONGS).map((song) => song.artist).filter(Boolean))].slice(0, MAX_ARTISTS)
    return {
        query,
        albums: albums.filter((album) => album.collectionId).map(fromAlbum),
        songs: merged,
        artists,
        people,
        lists,
        error: false,
    }
}
