import { useEffect, useState } from 'react'
import api from '../api/axios'
import { endsWithIncompleteHangul } from '../utils/hangulInput'
import { searchItunesAlbums, searchItunesArtists, searchItunesSongs } from '../utils/itunesSearch'
import { logError } from '../utils/logError'
import { findLocalizedArtist, MAX_SONGS, mergeSongs, needsArtistLookup, splitArtists, toAlbums } from '../utils/searchResults'

const DEBOUNCE_MS = 250
const ITUNES_MIN_LENGTH = 2
const INTERNAL_SIZE = 5
const MAX_ALBUMS = 5
const MAX_CACHE = 50
const NOT_LOADING = { songs: false, albums: false, people: false, lists: false }
const EMPTY = {
    query: '', albums: [], songs: [], artists: [], namedArtist: null, people: [], lists: [], loading: NOT_LOADING,
    error: false, songsError: false, albumsError: false, peopleError: false, listsError: false,
}

// 같은 검색어는 세션 동안 다시 요청하지 않음. 일부라도 실패한 결과는 저장하지 않으며 최대 개수를 넘어서는 오래된 항목 제거.
// 함께 찾는 종류가 다른 결과는 따로 저장
const cache = new Map()
const cacheKey = (query, { albums, artist, people, lists }) => `${albums}:${artist}:${people}:${lists}:${query}`

function cacheSet(key, value) {
    cache.delete(key)
    cache.set(key, value)
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value)
}

export function clearSearchResultsCache() {
    cache.clear()
}

const asList = (response) => (Array.isArray(response.data) ? response.data : [])

function startRequests(query, wants, signal) {
    const get = (url, params) => api.get(url, { params, signal, background: true })
    const searchable = query.length >= ITUNES_MIN_LENGTH
    const named = wants.artist ? get('/api/artists/search', { q: query }).then(asList) : null
    return Object.entries({
        // 자리가 적으므로 리뷰가 많은 곡부터
        own: get('/api/songs/search', { title: query, size: INTERNAL_SIZE, sort: 'reviewCount,desc' }).then((response) => response.data.content ?? []),
        itunes: searchable ? searchItunesSongs(query, signal) : null,
        albums: wants.albums && searchable ? searchItunesAlbums(query, signal) : null,
        named,
        // 서비스에 한글 이름이 저장된 아티스트는 iTunes에 다시 묻지 않음
        localized: named && searchable && needsArtistLookup(query)
            ? named.catch(() => []).then((found) => (found.length > 0 || signal.aborted ? [] : searchItunesArtists(query, signal)))
            : null,
        // 한글 이름은 한 글자로도 뜻이 있어 1자부터 찾음
        people: wants.people > 0 ? get('/api/users/search', { q: query, size: wants.people }).then(asList) : null,
        lists: wants.lists > 0 ? get('/api/lists/search', { q: query, size: wants.lists }).then(asList) : null,
    }).filter(([, request]) => request !== null)
}

// parts는 요청마다 { pending }, { value }, { failed } 가운데 하나. 보내지 않은 요청은 없음
function toResult(query, parts) {
    const pending = (name) => Boolean(parts[name]?.pending)
    const failed = (name) => Boolean(parts[name]?.failed)
    const value = (name) => parts[name]?.value ?? []
    // 한글 이름을 확인하기 전에 곡부터 보이면 나중에 아티스트 줄이 위로 끼어들므로 함께 기다림
    const songsLoading = ['own', 'itunes', 'named', 'localized'].some(pending)
    const { songs, artists } = songsLoading ? { songs: [], artists: [] } : mergeSongs(query, value('own'), value('itunes'))
    return {
        query,
        songs,
        artists,
        albums: toAlbums(value('albums')),
        namedArtist: value('named')[0] ?? (songsLoading ? null : findLocalizedArtist(query, value('localized'), value('itunes'))),
        people: value('people'),
        lists: value('lists'),
        loading: { songs: songsLoading, albums: pending('albums'), people: pending('people'), lists: pending('lists') },
        error: Object.values(parts).every((part) => part.failed),
        songsError: failed('itunes'),
        albumsError: failed('albums'),
        peopleError: failed('people'),
        listsError: failed('lists'),
    }
}

// 이전 결과를 새 결과로 바꿔도 되는 때. 이름이 같은 아티스트를 찾았으면 바로, 아니면 곡이 왔을 때.
// 아티스트도 함께 찾는 곳은 곡과 앨범을 비교해 가장 잘 맞는 하나를 맨 위에 두므로 앨범까지 기다림
function isReady({ query, songs, artists, namedArtist, loading }, wants) {
    if (wants.artist && splitArtists(query, artists, songs, namedArtist).match) return true
    return !loading.songs && !(wants.artist && loading.albums)
}

// rawQuery를 250ms 늦춰 요청한다. stale은 화면의 결과가 현재 입력보다 이전 것이라는 뜻이다.
// 묶음마다 도착하는 대로 채우고, 아직 오지 않은 묶음은 loading에 표시.
// 더 보기 때 다시 요청하지 않도록 캐시에는 받은 결과를 모두 두고 개수 제한은 돌려줄 때 적용.
// people·lists는 받아 올 회원·리스트 수. 검색 팔레트처럼 함께 찾는 곳에서만 0보다 크게 줌. 한쪽 검색이 실패하면 그 묶음만 비움.
// albumLimit이 0이면 앨범은 찾지 않음.
// artist를 켜면 한글 이름까지 이름이 같은 아티스트를 namedArtist로 함께 받음('아이유' → IU). 실패하면 null이고 나머지 결과는 그대로.
// retry는 실패한 검색어를 다시 요청(실패 결과는 캐시에 없어 그대로 다시 보냄)
export function useSearchResults(rawQuery, { albumLimit = MAX_ALBUMS, songLimit = MAX_SONGS, artist = false, people = 0, lists = 0 } = {}) {
    const trimmed = rawQuery.trim()
    const albums = albumLimit > 0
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
    const query = trimmed && cache.has(cacheKey(trimmed, { albums, artist, people, lists })) ? trimmed : debounced
    const key = cacheKey(query, { albums, artist, people, lists })

    useEffect(() => {
        if (!query || cache.has(key)) return undefined
        const wants = { albums, artist, people, lists }
        // 검색 창마다 자체 로딩 표시가 있어 화면 로딩 표시(background)에서 제외
        const controller = new AbortController()
        const { signal } = controller
        const requests = startRequests(query, wants, signal)
        const parts = Object.fromEntries(requests.map(([name]) => [name, { pending: true }]))

        const settle = (name, part) => {
            if (signal.aborted) return
            parts[name] = part
            const result = toResult(query, parts)
            const settled = Object.values(parts)
            if (settled.every((item) => item.value)) cacheSet(key, result)
            if (isReady(result, wants)) setFetched(result)
        }
        requests.forEach(([name, request]) => request.then(
            (value) => settle(name, { value }),
            (reason) => {
                if (!signal.aborted) logError(`Palette search failed: ${query}`, reason)
                settle(name, { failed: true })
            },
        ))

        return () => controller.abort()
    }, [query, key, albums, artist, people, lists, retryKey])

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
