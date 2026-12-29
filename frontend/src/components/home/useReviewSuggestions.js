import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import api from '../../api/axios'
import { usePlayer } from '../../context/playerState'
import { isCanceled } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'

export const MAX_SUGGESTIONS = 5

const LOADING = { loading: true, title: '', options: [] }
const NONE = { loading: false, title: '', options: [] }

// 검색 결과(searchResults)와 같은 모양으로 맞춰 고른 뒤의 처리를 함께 씀
const fromSong = (song) => ({
    key: `s${song.id}`,
    kind: 'song',
    itunesId: song.itunesTrackId,
    to: `/songs/${song.itunesTrackId || song.id}`,
    cover: song.imageUrl,
    title: song.title,
    artist: song.artist,
    sub: ['곡', song.artist].filter(Boolean).join(' · '),
    raw: song,
})

const fromTarget = (target) => {
    if (target.type === 'SONG') return fromSong({ ...target, id: target.songId, itunesTrackId: target.itunesId })
    return {
        key: `a${target.itunesId}`,
        kind: 'album',
        itunesId: target.itunesId,
        to: `/albums/${target.itunesId}`,
        cover: target.imageUrl,
        title: target.title,
        sub: ['앨범', target.artist].filter(Boolean).join(' · '),
        raw: {
            artistName: target.artist,
            releaseDate: target.releaseYear ? new Date(target.releaseYear, 0, 1).toISOString() : null,
        },
    }
}

// 앞 묶음이 비었거나 실패하면 다음 묶음. 들은 기록과 인기 곡은 이미 평가한 것을 뺌.
// 나중에 듣기는 응답에 평가 여부가 없고 확인하려면 항목마다 요청해야 해 그대로 둠(고르면 수정으로 열림)
const SOURCES = [
    {
        title: '최근 들은 곡·앨범',
        // 같은 곡을 여러 날 듣거나 이미 평가한 기록을 빼고도 남도록 한 번에 받을 수 있는 만큼
        url: (userId) => `/api/users/${userId}/listens?size=50`,
        read: (entries) => entries.filter((entry) => !entry.reviewId).map((entry) => fromTarget(entry.target)),
    },
    {
        title: '나중에 듣기에 담은 곡·앨범',
        url: (userId) => `/api/users/${userId}/listen-later?size=20`,
        read: (entries) => entries.filter((entry) => entry.target.type !== 'ARTIST').map((entry) => fromTarget(entry.target)),
    },
    {
        title: '지금 인기 곡',
        url: () => `/api/songs/popular?size=${MAX_SUGGESTIONS}&excludeReviewed=true`,
        read: (songs) => songs.filter((song) => song.itunesTrackId).map(fromSong),
    },
]

const uniqueByKey = (options) => [...new Map(options.map((option) => [option.key, option])).values()]

const loadOptions = async (source, userId, signal) => {
    // 창 안에 자체 로딩 표시가 있어 화면 로딩 표시(background)에서 제외
    const { data } = await api.get(source.url(userId), { signal, background: true })
    return uniqueByKey(source.read(data.content)).slice(0, MAX_SUGGESTIONS)
}

// 모두 함께 요청하고 확인은 우선순위대로. 뒤 묶음이 먼저 와도 앞 묶음이 정해지기 전에는 쓰지 않아 보인 목록이 바뀌지 않음
async function loadSuggestions(userId, signal) {
    // 확인하기 전에 실패하거나 끝내 쓰지 않는 요청도 있어 거절을 값으로 바꿔 둠
    const requests = SOURCES.map((source) => loadOptions(source, userId, signal).then(
        (options) => ({ title: source.title, options }),
        (error) => ({ title: source.title, options: [], error }),
    ))
    for (const request of requests) {
        const { title, options, error } = await request
        if (error) {
            if (isCanceled(error, signal)) return NONE
            logError(`Review suggestions failed: ${title}`, error)
        }
        if (options.length > 0) return { loading: false, title, options }
    }
    return NONE
}

// 평가할 곡·앨범 찾기 창에서 검색어를 넣기 전에 보일 목록 한 묶음. 창을 열 때 한 번만 요청
export function useReviewSuggestions(userId) {
    const [suggestions, setSuggestions] = useState(LOADING)

    useEffect(() => {
        if (!userId) return undefined
        const controller = new AbortController()
        loadSuggestions(userId, controller.signal).then((next) => {
            if (controller.signal.aborted) return
            setSuggestions(next)
            // 고르고 남은 요청. 바로 이어질 검색 요청과 연결을 다투지 않도록 취소
            controller.abort()
        })
        return () => controller.abort()
    }, [userId])

    return suggestions
}

const DETAIL_PATH = /^\/(songs|albums)\/(\d+)\/?$/
const NO_HERE = { loading: false, title: '', option: null, covers: () => false }

const loadAlbum = async (id, config) => {
    const { data } = await api.get(`/api/albums/${id}`, config)
    return fromTarget({ ...data, type: 'ALBUM', itunesId: data.itunesCollectionId })
}

// 저장된 곡 번호로 된 옛 주소도 열리도록 곡 상세와 같은 순서로 조회
const loadSong = async (id, config) => {
    const { data } = await api.get(`/api/songs/itunes/${id}`, config).catch((error) => {
        if (error.response?.status !== 404) throw error
        return api.get(`/api/songs/${id}`, config)
    })
    return fromSong(data)
}

const fromPlayer = (item) => ({
    ...fromSong({ itunesTrackId: Number(item.id), title: item.title, artist: item.artist, imageUrl: item.cover }),
    key: `p${item.id}`,
    previewUrl: item.previewUrl,
})

// 목록 위에 따로 보일 하나. 곡·앨범 상세를 보는 중이면 그 대상, 아니면 플레이어에 올라 있는 곡.
// 창이 열린 뒤 다음 곡으로 넘어가도 누르려던 줄이 바뀌지 않게 열 때의 곡으로 고정.
// covers는 아래 목록에서 같은 대상을 빼는 용도
export function useHereSuggestion() {
    const { pathname } = useLocation()
    const { current } = usePlayer()
    const [listening] = useState(current)
    const [, section, id] = pathname.match(DETAIL_PATH) ?? []
    const [viewed, setViewed] = useState({ loading: true, option: null })

    useEffect(() => {
        if (!id) return undefined
        const controller = new AbortController()
        const load = section === 'albums' ? loadAlbum : loadSong
        load(id, { signal: controller.signal, background: true })
            .then((option) => setViewed({ loading: false, option }))
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('Failed to load viewed music', error)
                setViewed({ loading: false, option: null })
            })
        return () => controller.abort()
    }, [section, id])

    const here = (title, kind, itunesId, state) => ({
        ...state,
        title,
        covers: (option) => option.kind === kind && String(option.itunesId) === String(itunesId),
    })
    if (id) {
        if (!viewed.loading && !viewed.option) return NO_HERE
        const kind = section === 'albums' ? 'album' : 'song'
        return here(kind === 'album' ? '지금 보는 앨범' : '지금 보는 곡', kind, viewed.option?.itunesId ?? id, viewed)
    }
    if (listening) return here('지금 듣는 곡', 'song', listening.id, { loading: false, option: fromPlayer(listening) })
    return NO_HERE
}
