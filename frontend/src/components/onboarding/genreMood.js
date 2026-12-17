import { AudioWaveform, CassetteTape, Clapperboard, Disc3, Glasses, Guitar, Heart, MicVocal, Music2, Piano, Radio, Sparkles, TreePine } from 'lucide-react'
import api from '../../api/axios'

// 온보딩 전용 장르 무드. from·to는 타일의 옅은 그라데이션(검정 글자 대비 유지), glow는 배경 광원 색
export const GENRE_MOODS = {
    KPOP: { icon: Sparkles, from: '#ffd6e8', to: '#e9d5ff', glow: '#ec4899' },
    JPOP: { icon: CassetteTape, from: '#bae6fd', to: '#fbcfe8', glow: '#0ea5e9' },
    POP: { icon: MicVocal, from: '#fef08a', to: '#fbcfe8', glow: '#f59e0b' },
    HIPHOP: { icon: Radio, from: '#fed7aa', to: '#fecaca', glow: '#f97316' },
    RNB: { icon: Glasses, from: '#ddd6fe', to: '#fbcfe8', glow: '#8b5cf6' },
    ROCK: { icon: Guitar, from: '#fecaca', to: '#e7e5e4', glow: '#ef4444' },
    ALTERNATIVE: { icon: Disc3, from: '#bbf7d0', to: '#a5f3fc', glow: '#10b981' },
    ELECTRONIC: { icon: AudioWaveform, from: '#a5f3fc', to: '#c7d2fe', glow: '#06b6d4' },
    BALLAD: { icon: Heart, from: '#fecdd3', to: '#fde68a', glow: '#f43f5e' },
    JAZZ: { icon: Music2, from: '#fde68a', to: '#e7e5e4', glow: '#d97706' },
    CLASSICAL: { icon: Piano, from: '#e7e5e4', to: '#c7d2fe', glow: '#6366f1' },
    SOUNDTRACK: { icon: Clapperboard, from: '#c7d2fe', to: '#e9d5ff', glow: '#4f46e5' },
    FOLK: { icon: TreePine, from: '#d9f99d', to: '#fef3c7', glow: '#65a30d' },
}

const FALLBACK_MOOD = { icon: Music2, from: '#f5f5f7', to: '#e8e8ed', glow: '#8e8e93' }

export const moodOf = (code) => GENRE_MOODS[code] || FALLBACK_MOOD

export const genreGradient = (code) => {
    const mood = moodOf(code)
    return `linear-gradient(135deg, ${mood.from} 0%, ${mood.to} 100%)`
}

// 단계를 오가도 다시 받지 않도록 화면을 연 동안 한 번만
let genresPromise = null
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

// 장르 타일 오른쪽 아래에 얹는 대표 커버 두 장. 실패하면 커버 없이 타일만
export function fetchGenreCovers(code) {
    if (!coverPromises.has(code)) {
        coverPromises.set(code, api.get(`/api/songs/popular?genres=${code}&size=2&page=0`)
            .then((response) => (response.data.content || []).map((song) => song.imageUrl).filter(Boolean))
            .catch(() => {
                coverPromises.delete(code)
                return []
            }))
    }
    return coverPromises.get(code)
}

// 테스트에서 화면마다 새로 받도록 비움
export function resetGenreCache() {
    genresPromise = null
    coverPromises.clear()
}
