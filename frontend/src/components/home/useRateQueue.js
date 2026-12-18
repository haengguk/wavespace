import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import { genreLabel } from '../../utils/genreLabel'
import { logError } from '../../utils/logError'
import { skippedSongs } from '../../utils/rateSkips'

export const MAX_SONGS = 5
// 많이 담아 둔 회원에게도 장르 인기 곡이 나오도록 담은 곡 몫을 제한
const MAX_SAVED = 3
const SAVED_URL = '/api/dig/saved?page=0&size=24'
const MY_REVIEWS_URL = '/api/users/me/reviews'
const PICKS_SIZE = 20

const LOADING = { state: 'loading', songs: [] }

const toSong = (song, source) => ({
    trackId: song.itunesTrackId,
    title: song.title,
    artist: song.artist,
    imageUrl: song.imageUrl,
    source,
    raw: song,
})

async function loadQueue({ userId, genres, shownIds, signal }) {
    // 칸 안에 자체 로딩 표시가 있어 화면 로딩 표시(background)에서 제외
    const get = async (url) => (await api.get(url, { signal, background: true })).data
    const skipped = skippedSongs(userId)
    const fresh = (song) => song?.itunesTrackId && !skipped.has(song.itunesTrackId)
    // 한쪽이 실패해도 다른 쪽으로 채움
    const orNone = (label) => (error) => {
        if (!isCanceled(error, signal)) logError(label, error)
        return []
    }

    // 담은 곡 응답에는 평가 여부가 없어 내 평가와 견줌. 확인하지 못하면 이미 평가한 곡을 권할 수 있어 담은 곡은 쓰지 않음
    const loadSaved = async () => {
        const songs = ((await get(SAVED_URL)).content ?? []).map((entry) => entry.song).filter(fresh)
        if (songs.length === 0) return []
        const rated = new Set((await get(MY_REVIEWS_URL)).map((review) => review.songItunesTrackId))
        return songs.filter((song) => !rated.has(song.itunesTrackId)).map((song) => toSong(song, '디깅에서 담은 곡'))
    }
    // 바로 위 선반에 보이는 곡은 뺌
    const loadPicks = async () => {
        if (genres.length === 0) return []
        const { content } = await get(`/api/songs/popular?genres=${genres.join(',')}&size=${PICKS_SIZE}&excludeReviewed=true`)
        return (content ?? [])
            .filter((song) => fresh(song) && !shownIds.includes(song.itunesTrackId))
            .map((song) => toSong(song, [genreLabel(song.genre), '인기 곡'].filter(Boolean).join(' ')))
    }

    const [saved, picks] = await Promise.all([
        loadSaved().catch(orNone('디깅에서 담은 곡을 불러오지 못했습니다.')),
        loadPicks().catch(orNone('장르 인기 곡을 불러오지 못했습니다.')),
    ])
    // 양쪽에 다 있는 곡은 담은 곡으로만
    const savedIds = new Set(saved.map((song) => song.trackId))
    const others = picks.filter((song) => !savedIds.has(song.trackId))
    // 담은 곡을 몫만큼 앞에, 장르 곡으로 채우고, 그래도 모자라면 남은 담은 곡
    return [...saved.slice(0, MAX_SAVED), ...others, ...saved.slice(MAX_SAVED)].slice(0, MAX_SONGS)
}

// 홈 별점 칸에 차례로 보일 곡. 홈을 열 때 한 번 정하고, 평가하거나 넘겨도 남은 순서는 그대로.
// genres와 shownIds는 아직 모르면 null
export default function useRateQueue({ userId, genres, shownIds }) {
    const [queue, setQueue] = useState(LOADING)
    const key = userId && genres && shownIds ? `${userId}|${genres.join(',')}|${shownIds.join(',')}` : null

    useEffect(() => {
        if (!key) return undefined
        const controller = new AbortController()
        const [id, genreCodes, shown] = key.split('|')
        loadQueue({
            userId: id,
            genres: genreCodes ? genreCodes.split(',') : [],
            shownIds: shown ? shown.split(',').map(Number) : [],
            signal: controller.signal,
        }).then((songs) => {
            if (!controller.signal.aborted) setQueue({ state: 'ready', songs })
        })
        return () => controller.abort()
    }, [key])

    return queue
}
