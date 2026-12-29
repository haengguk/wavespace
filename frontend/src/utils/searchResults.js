import { artistKey, songKey, titleKey } from './songIdentity'

export const MAX_SONGS = 6
const MAX_ARTISTS = 3

const fromInternal = (song) => ({
    key: `s${song.id}`,
    itunesId: song.itunesTrackId ? String(song.itunesTrackId) : null,
    to: `/songs/${song.itunesTrackId || song.id}`,
    cover: song.imageUrl,
    title: song.title,
    artist: song.artist,
    artistId: song.itunesArtistId ?? null,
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
        artistId: track.artistId ?? null,
        previewUrl: track.previewUrl ?? null,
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

// 참여 표기(feat.)를 뗀 제목에 검색어가 낱말 단위로 들어 있는지. 'IU'로 찾을 때 'Titanium'이 걸리는 것 방지
const FEATURED = /\s*(?:[([]\s*(?:feat|ft|with)\b|\b(?:feat|ft)\.).*$/iu
const words = (text) => ` ${(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`
const titleHas = (title, query) => words((title ?? '').replace(FEATURED, '')).includes(words(query))

// 'LUSH monday'처럼 제목과 아티스트를 함께 친 검색어에서 둘 다 맞는 곡을 앞으로. 참여 아티스트(feat.)는 아티스트로 셈.
// 맨 앞 곡에 이미 모든 낱말이 있으면 순서 유지. 'Love in the Dark'에서 'the'가 아티스트 이름에만 있는 곡이 올라오는 것 방지
export function titleAndArtistFirst(query, songs, read = (song) => song) {
    const wanted = words(query).trim().split(' ').filter(Boolean)
    if (wanted.length < 2 || songs.length === 0) return songs
    const places = (song) => {
        const { title, artist } = read(song)
        const featured = (title ?? '').match(FEATURED)?.[0] ?? ''
        const names = words(`${artist ?? ''} ${featured}`)
        return wanted.map((word) => ({ inTitle: titleHas(title, word), inArtist: names.includes(` ${word}`) }))
    }
    if (places(songs[0]).every(({ inTitle, inArtist }) => inTitle || inArtist)) return songs
    const both = new Set(songs.filter((song) => {
        const found = places(song)
        return found.every(({ inTitle, inArtist }) => inTitle || inArtist)
            && found.some(({ inTitle }) => !inTitle) && found.some(({ inArtist }) => !inArtist)
    }))
    return both.size === 0 ? songs : [...both, ...songs.filter((song) => !both.has(song))]
}

// 서비스에서 리뷰를 받은 곡은 제목이 맞으면 맨 앞. 나머지 서비스 곡은 제목에 검색어가 들어 있을 뿐이라
// iTunes에도 나온 곡이면 그 자리에, 아니면 맨 뒤에 둠. 같은 ID이거나 제목·아티스트가 같으면 서비스 곡만 남김.
// 서비스 곡 응답에는 미리듣기 주소가 없어 빠지는 iTunes 곡의 것을 물려받음. iTunes에 없던 곡은 undefined(아직 모름)
export function mergeSongs(query, internal, itunes) {
    const keyOf = (song) => songKey(song.title, song.artist)
    const same = (a, b) => (a.itunesId !== null && a.itunesId === b.itunesId) || (keyOf(a) !== null && keyOf(a) === keyOf(b))
    const tracks = itunes.map(fromItunes)
    const own = dedupeSongs(internal.map(fromInternal))
        .map((song) => ({ ...song, previewUrl: tracks.find((track) => same(track, song))?.previewUrl }))
    const reviewed = own.filter((song) => song.reviewCount > 0 && titleHas(song.title, query))
    const rest = own.filter((song) => !reviewed.includes(song))
    const placed = new Set()
    const found = tracks.flatMap((song) => {
        if (reviewed.some((item) => same(item, song))) return []
        const mine = rest.find((item) => same(item, song))
        if (!mine) return [song]
        if (placed.has(mine)) return []
        placed.add(mine)
        return [mine]
    })
    const merged = [...reviewed, ...found, ...rest.filter((song) => !placed.has(song))]
    const songs = markLead(titleAndArtistFirst(query, merged), itunes[0])
    const artists = [...new Set(songs.slice(0, MAX_SONGS).map((song) => song.artist).filter(Boolean))].slice(0, MAX_ARTISTS)
    return { songs, artists }
}

export const toAlbums = (albums) => albums.filter((album) => album.collectionId).map(fromAlbum)

// iTunes는 '빈지노'의 곡을 영어 이름 Beenzino로 줘 이름만 비교해서는 같은 사람인지 알 수 없음.
// 영어로 찾을 때는 곡의 아티스트 이름과 바로 비교할 수 있어 한글·한자·가나가 든 검색어만 해당
const LOCAL_SCRIPT = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7A3]/
export const needsArtistLookup = (query) => LOCAL_SCRIPT.test(query)

// iTunes 아티스트 검색의 첫 번째가 앞쪽 곡에도 둘 이상 나와야 같은 사람으로 봄. '밤편지'에 밤편지레이블이 올라오는 것 방지.
// 띄어 쓴 검색어는 '아이유 밤편지'처럼 이름과 제목을 함께 적었을 수 있어 앞쪽 곡에서 하나까지만 다른 아티스트일 때
export function findLocalizedArtist(query, candidates, tracks) {
    const candidate = candidates[0]
    if (!candidate) return null
    const id = String(candidate.itunesArtistId)
    const head = tracks.slice(0, MAX_SONGS)
    const own = head.filter((track) => String(track.artistId) === id
        || artistKey(track.artistName).split('|').includes(titleKey(candidate.name)))
    const needed = Math.max(Math.min(2, head.length), /\s/.test(query.trim()) ? head.length - 1 : 0)
    if (own.length === 0 || own.length < needed) return null
    // 아래 곡 줄과 같은 이름으로 보이도록 곡에 적힌 이름 우선
    return { name: own.find((track) => String(track.artistId) === id)?.artistName ?? candidate.name, itunesArtistId: candidate.itunesArtistId }
}

// 검색어와 이름이 같은 아티스트 하나를 따로 꺼냄. 부분 일치는 제외.
// artists에는 앞쪽 곡의 아티스트만 있어 제목에 검색어가 든 다른 곡이 앞을 채우면 빠지므로 나머지 곡에서도 찾음.
// 찾은 곡에 없으면 한글 이름으로 찾은 아티스트(named)
export function splitArtists(query, artists, songs, named) {
    const key = titleKey(query)
    const found = key === '' ? undefined : [...artists, ...songs.map((song) => song.artist)].find((name) => titleKey(name) === key)
    const match = found ? { name: found } : named ?? null
    return { match, others: match ? artists.filter((name) => titleKey(name) !== titleKey(match.name)) : artists }
}

// 아티스트 이름 → iTunes 번호. 사진과 화면 주소가 같은 사람을 가리키도록 번호로 이음. 같은 이름이 여럿이면 앞쪽 곡
export function artistIdsByName(songs) {
    const ids = new Map()
    songs.forEach(({ artist, artistId }) => {
        if (artist && artistId && !ids.has(artist)) ids.set(artist, artistId)
    })
    return ids
}

// iTunes 곡·앨범 검색만 실패하면 원래 없는 것처럼 보이므로 따로 알릴 문구. 서비스 곡이라도 나왔으면 '일부 곡'
export function searchFailureText({ songs, songsError, albumsError }) {
    const missing = [songsError && (songs.length > 0 ? '일부 곡' : '곡'), albumsError && '앨범'].filter(Boolean)
    return missing.length > 0 ? `${missing.join('과 ')}을 불러오지 못했습니다.` : ''
}
