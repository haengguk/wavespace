import { useEffect, useState } from 'react'
import api from '../api/axios'
import { endsWithIncompleteHangul } from '../utils/hangulInput'
import { logError } from '../utils/logError'
import { MAX_SONGS, mergeSearchResults } from '../utils/searchResults'

const DEBOUNCE_MS = 250
const ITUNES_MIN_LENGTH = 2
const INTERNAL_SIZE = 5
const MAX_ALBUMS = 5
const MAX_CACHE = 50
const EMPTY = { query: '', albums: [], songs: [], artists: [], namedArtist: null, people: [], lists: [], error: false, peopleError: false, listsError: false }

// 같은 검색어는 세션 동안 다시 요청하지 않음. 일부라도 실패한 결과는 저장하지 않으며 최대 개수를 넘어서는 오래된 항목 제거.
// 이름이 같은 아티스트·회원·리스트를 함께 찾은 결과는 음악만 찾은 결과와 따로 저장
const cache = new Map()
const cacheKey = (query, artist, people, lists) => `${artist}:${people}:${lists}:${query}`

function cacheSet(key, value) {
    cache.delete(key)
    cache.set(key, value)
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value)
}

export function clearSearchResultsCache() {
    cache.clear()
}

// rawQuery를 250ms 늦춰 요청한다. stale은 화면의 결과가 현재 입력보다 이전 것이라는 뜻이다.
// 더 보기 때 다시 요청하지 않도록 캐시에는 받은 결과를 모두 두고 개수 제한은 돌려줄 때 적용.
// people·lists는 받아 올 회원·리스트 수. 검색 팔레트처럼 함께 찾는 곳에서만 0보다 크게 줌. 한쪽 검색이 실패하면 그 묶음만 비움.
// artist를 켜면 한글 별칭까지 이름이 정확히 같은 아티스트를 namedArtist로 함께 받음('아이유' → IU). 실패하면 null이고 나머지 결과는 그대로.
// retry는 실패한 검색어를 다시 요청(실패 결과는 캐시에 없어 그대로 다시 보냄)
export function useSearchResults(rawQuery, { albumLimit = MAX_ALBUMS, songLimit = MAX_SONGS, artist = false, people = 0, lists = 0 } = {}) {
    const trimmed = rawQuery.trim()
    const [debounced, setDebounced] = useState('')
    const [fetched, setFetched] = useState(EMPTY)
    const [retryKey, setRetryKey] = useState(0)

    // 미완성 한글로 끝나면 음절이 완성될 때까지 요청 보류. 그동안 결과는 이전 검색어 것이라 stale로 표시
    useEffect(() => {
        if (endsWithIncompleteHangul(trimmed)) return undefined
        const timer = setTimeout(() => setDebounced(trimmed), DEBOUNCE_MS)
        return () => clearTimeout(timer)
    }, [trimmed])

    // 이미 받은 검색어는 기다리지 않고 바로 쓴다.
    const query = trimmed && cache.has(cacheKey(trimmed, artist, people, lists)) ? trimmed : debounced
    const key = cacheKey(query, artist, people, lists)

    useEffect(() => {
        if (!query || cache.has(key)) return undefined
        // 검색 창마다 자체 로딩 표시가 있어 화면 로딩 표시(background)에서 제외
        const controller = new AbortController()
        const { signal } = controller
        const internal = api.get('/api/songs/search', { params: { title: query, size: INTERNAL_SIZE }, signal, background: true })
            .then((response) => response.data.content ?? [])
        // 보내지 않은 요청은 null. 오류 판정은 실제로 보낸 요청만 셈
        const itunes = query.length >= ITUNES_MIN_LENGTH
            ? api.get('/api/music/search', { params: { term: query, type: 'song' }, signal, background: true })
                .then((response) => (Array.isArray(response.data) ? response.data : []))
            : null

        const albums = query.length >= ITUNES_MIN_LENGTH
            ? api.get('/api/music/search', { params: { term: query, type: 'album' }, signal, background: true })
                .then((response) => (Array.isArray(response.data) ? response.data : []))
            : null

        // 한글 이름은 한 글자로도 뜻이 있어 1자부터 찾음
        const members = people > 0
            ? api.get('/api/users/search', { params: { q: query, size: people }, signal, background: true })
                .then((response) => (Array.isArray(response.data) ? response.data : []))
            : null
        const musicLists = lists > 0
            ? api.get('/api/lists/search', { params: { q: query, size: lists }, signal, background: true })
                .then((response) => (Array.isArray(response.data) ? response.data : []))
            : null
        const named = artist
            ? api.get('/api/artists/search', { params: { q: query }, signal, background: true })
                .then((response) => (Array.isArray(response.data) ? response.data : []))
            : null
        const requests = [internal, itunes, albums, members, musicLists, named]

        Promise.allSettled(requests.map((request) => request ?? Promise.resolve([]))).then((results) => {
            if (signal.aborted) return
            const failedAt = (index) => requests[index] !== null && results[index].status === 'rejected'
            const failed = results.filter((_, index) => failedAt(index))
            failed.forEach((result) => logError(`Palette search failed: ${query}`, result.reason))
            if (failed.length === requests.filter(Boolean).length) {
                setFetched({ ...EMPTY, query, error: true })
                return
            }
            const value = (index) => (results[index].status === 'fulfilled' ? results[index].value : [])
            const result = {
                ...mergeSearchResults(query, value(0), value(1), value(2), value(3), value(4)),
                namedArtist: value(5)[0] ?? null,
                peopleError: failedAt(3),
                listsError: failedAt(4),
            }
            if (failed.length === 0) cacheSet(key, result)
            setFetched(result)
        })

        return () => controller.abort()
    }, [query, key, artist, people, lists, retryKey])

    // 비운 결과는 지금 입력과 검색어가 달라 stale로 잡혀 다시 받는 동안 로딩 표시
    const retry = () => {
        setFetched(EMPTY)
        setRetryKey((value) => value + 1)
    }

    const data = cache.get(key) ?? fetched
    return {
        ...data,
        albums: data.albums.slice(0, albumLimit),
        songs: data.songs.slice(0, songLimit),
        moreAlbums: data.albums.length > albumLimit,
        moreSongs: data.songs.length > songLimit,
        stale: Boolean(trimmed) && data.query !== trimmed,
        retry,
    }
}
