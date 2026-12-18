import api from '../api/axios'
import { songKey } from './songIdentity'

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search'
// 어느 쪽으로 찾아도 같은 결과가 나오도록 백엔드 ItunesClient와 같은 조건
const DIRECT_PARAMS = {
    song: { media: 'music', entity: 'song', attribute: 'songTerm', limit: 50 },
    album: { entity: 'album', limit: 10 },
    artist: { media: 'music', entity: 'musicArtist', limit: 5 },
}
const SERVER_REQUESTS = {
    song: (term) => ['/api/music/search', { term, type: 'song' }],
    album: (term) => ['/api/music/search', { term, type: 'album' }],
    artist: (term) => ['/api/music/artists', { term }],
}
const DIRECT_TIMEOUT_MS = 3_000
const DIRECT_RETRY_MS = 10 * 60 * 1000
const RATINGS_TIMEOUT_MS = 3_000

let serverOnlyUntil = 0

export function resetItunesDirect() {
    serverOnlyUntil = 0
}

// 로그인 토큰이 Apple로 나가지 않도록 api(axios) 대신 fetch 사용. 직접 받을 수 없으면 null
async function fetchDirect(kind, term, signal) {
    if (Date.now() < serverOnlyUntil) return null
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal.addEventListener('abort', abort)
    const timer = setTimeout(abort, DIRECT_TIMEOUT_MS)
    try {
        const response = await fetch(`${ITUNES_SEARCH_URL}?${new URLSearchParams({ ...DIRECT_PARAMS[kind], term })}`, {
            signal: controller.signal,
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
        })
        if (!response.ok) return null
        return (await response.json()).results ?? []
    } catch {
        // 아이폰은 Apple이 음악 앱 주소(musics://)로 돌려보내 늘 실패하므로 한동안 서버로만 요청
        if (!signal.aborted) serverOnlyUntil = Date.now() + DIRECT_RETRY_MS
        return null
    } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
    }
}

async function fetchFromServer(kind, term, signal) {
    const [url, params] = SERVER_REQUESTS[kind](term)
    const { data } = await api.get(url, { params, signal, background: true })
    return Array.isArray(data) ? data : []
}

// 직접 받은 결과에는 리뷰 통계가 없으므로 우리 서버에서 받아 붙임. 실패하면 통계 없이 그대로
async function withRatings(results, { idKey, param, group }, signal) {
    const ids = results.map((result) => result[idKey]).filter(Boolean)
    if (ids.length === 0) return results
    try {
        const { data } = await api.get('/api/music/ratings', {
            params: { [param]: ids.join(',') }, signal, background: true, timeout: RATINGS_TIMEOUT_MS,
        })
        const ratings = new Map(data[group].map((rating) => [rating.itunesId, rating]))
        return results.map((result) => {
            const rating = ratings.get(result[idKey])
            return rating ? { ...result, reviewCount: rating.reviewCount, averageRating: rating.averageRating } : result
        })
    } catch {
        return results
    }
}

const isSong = (track) => track.kind == null || track.kind === 'song'

// 작을수록 대표. 리뷰가 달린 곡, 정규 음반, 싱글, 컴필레이션 순이고 가사를 고친 판은 뒤로
const representativeRank = (track) => [
    -(track.reviewCount ?? 0),
    track.collectionArtistName && track.collectionArtistName.toLowerCase() !== track.artistName?.toLowerCase() ? 1 : 0,
    track.collectionName?.toLowerCase().endsWith(' - single') ? 1 : 0,
    track.trackExplicitness === 'cleaned' ? 1 : 0,
]

function isBetter(track, current) {
    const [a, b] = [representativeRank(track), representativeRank(current)]
    const index = a.findIndex((value, i) => value !== b[i])
    return index >= 0 && a[index] < b[index]
}

// 백엔드 SearchResultDuplicates.representatives와 같은 규칙. 묶인 곡은 처음 나온 자리에 대표 하나만 둠
export function representativeTracks(tracks) {
    const byKey = new Map()
    tracks.filter(isSong).forEach((track) => {
        const key = songKey(track.trackName, track.artistName) ?? `id:${track.trackId}`
        const current = byKey.get(key)
        if (!current || isBetter(track, current)) byKey.set(key, track)
    })
    return [...byKey.values()]
}

// 서버 한 대의 iTunes 호출 한도(분당 약 20회)를 모든 방문자가 나눠 쓰지 않도록 브라우저에서 먼저 직접 요청하고, 안 되면 서버로 요청
export async function searchItunesSongs(term, signal) {
    const direct = await fetchDirect('song', term, signal)
    if (!direct) return fetchFromServer('song', term, signal)
    return representativeTracks(await withRatings(direct.filter(isSong), { idKey: 'trackId', param: 'trackIds', group: 'songs' }, signal))
}

export async function searchItunesAlbums(term, signal) {
    const direct = await fetchDirect('album', term, signal)
    if (!direct) return fetchFromServer('album', term, signal)
    return withRatings(direct, { idKey: 'collectionId', param: 'collectionIds', group: 'albums' }, signal)
}

// [{ name, itunesArtistId }]. 이름이 비슷한 다른 아티스트도 섞여 있음
export async function searchItunesArtists(term, signal) {
    const direct = await fetchDirect('artist', term, signal)
    if (!direct) return fetchFromServer('artist', term, signal)
    return direct.filter((artist) => artist.artistId && artist.artistName)
        .map((artist) => ({ name: artist.artistName, itunesArtistId: artist.artistId }))
}
