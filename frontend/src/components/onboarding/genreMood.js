import { AudioWaveform, CassetteTape, Clapperboard, Disc3, Glasses, Guitar, Heart, MicVocal, Music2, Piano, Radio, Sparkles, TreePine } from 'lucide-react'
import api from '../../api/axios'

export const GENRE_ICONS = {
    KPOP: Sparkles,
    JPOP: CassetteTape,
    POP: MicVocal,
    HIPHOP: Radio,
    RNB: Glasses,
    ROCK: Guitar,
    ALTERNATIVE: Disc3,
    ELECTRONIC: AudioWaveform,
    BALLAD: Heart,
    JAZZ: Music2,
    CLASSICAL: Piano,
    SOUNDTRACK: Clapperboard,
    FOLK: TreePine,
}

export const FALLBACK_ICON = Music2

// 앞쪽 커버가 모두 검정·흰색인 장르(힙합은 여섯 번째에야 색이 나옴)도 스테이지 색을 얻을 만큼
const GENRE_COVERS = 10
// 첫 화면의 색을 고를 만큼. 대부분 무채색인 날에도 색이 있는 커버가 들도록 넉넉히
const POPULAR_SONGS = 20

// 단계를 오가도 다시 받지 않도록 화면을 연 동안 한 번만
let genresPromise = null
let popularPromise = null
const coverPromises = new Map()

export function fetchGenres() {
    if (!genresPromise) {
        genresPromise = api.get('/api/genres/preferred')
            .then((response) => response.data)
            .catch((error) => {
                genresPromise = null
                throw error
            })
    }
    return genresPromise
}

// 같은 앨범의 곡은 커버가 같으므로 커버 주소로 한 번만
const uniqueCovers = (songs) => {
    const seen = new Set()
    return (songs || []).filter((song) => song.imageUrl && !seen.has(song.imageUrl) && seen.add(song.imageUrl))
}

// 장르 인기 곡의 서로 다른 커버 주소. 실패하면 커버 없이 타일만
export function fetchGenreCovers(code) {
    if (!coverPromises.has(code)) {
        coverPromises.set(code, api.get(`/api/songs/popular?genres=${code}&size=${GENRE_COVERS}&page=0`)
            .then((response) => uniqueCovers(response.data.content).map((song) => song.imageUrl))
            .catch(() => {
                coverPromises.delete(code)
                return []
            }))
    }
    return coverPromises.get(code)
}

// 커버가 서로 다른 인기 곡. 스테이지의 첫 색과 빈자리, 마무리 화면의 그림에 사용
export function fetchPopularSongs() {
    if (!popularPromise) {
        popularPromise = api.get(`/api/songs/popular?size=${POPULAR_SONGS}`)
            .then((response) => uniqueCovers(response.data.content))
            .catch((error) => {
                popularPromise = null
                throw error
            })
    }
    return popularPromise
}

// 테스트에서 화면마다 새로 받도록 비움
export function resetGenreCache() {
    genresPromise = null
    popularPromise = null
    coverPromises.clear()
}
