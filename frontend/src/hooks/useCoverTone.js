import { useEffect, useState } from 'react'
import { FALLBACK_LIGHT, toneFromPixels, toneSourceUrl } from '../utils/coverTone'

const SAMPLE = 32
const TIMEOUT_MS = 2000
const STORAGE_PREFIX = 'mb-cover-tone:2:'

const memory = new Map()
const pending = new Map()

function readStored(src) {
    try {
        const raw = sessionStorage.getItem(STORAGE_PREFIX + src)
        return raw ? JSON.parse(raw) : null
    } catch {
        return null
    }
}

function store(src, tone) {
    memory.set(src, tone)
    try {
        sessionStorage.setItem(STORAGE_PREFIX + src, JSON.stringify(tone))
    } catch {
        // 저장 공간이 없거나 막힌 브라우저는 메모리 캐시만 사용
    }
}

// 계산해 둔 머리 색. 추출할 수 없는 주소는 바로 연회색, 아직 모르면 null
export function cachedCoverTone(url) {
    const src = toneSourceUrl(url)
    if (!src) return FALLBACK_LIGHT
    if (memory.has(src)) return memory.get(src)
    const stored = readStored(src)
    if (stored) memory.set(src, stored)
    return stored
}

function readPixels(image) {
    const canvas = document.createElement('canvas')
    canvas.width = SAMPLE
    canvas.height = SAMPLE
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(image, 0, 0, SAMPLE, SAMPLE)
    return context.getImageData(0, 0, SAMPLE, SAMPLE).data
}

// 화면에 보이는 큰 <img>와 별개로 작은 이미지를 익명 요청으로 받아 읽음(보이는 이미지에 crossOrigin을 붙이면 허용 안 하는 호스트에서 깨짐).
// 2초가 지나면 기다리는 쪽에는 연회색을 주고, 늦게 도착한 결과는 다음 표시를 위해 캐시에만 반영
export function loadCoverTone(url) {
    const cached = cachedCoverTone(url)
    if (cached) return Promise.resolve(cached)
    const src = toneSourceUrl(url)
    if (pending.has(src)) return pending.get(src)

    const promise = new Promise((resolve) => {
        const image = new Image()
        let settled = false
        const settle = (tone) => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            resolve(tone)
        }
        const timer = setTimeout(() => {
            pending.delete(src)
            settle(FALLBACK_LIGHT)
        }, TIMEOUT_MS)
        image.crossOrigin = 'anonymous'
        image.decoding = 'async'
        image.onload = () => {
            pending.delete(src)
            let tone = FALLBACK_LIGHT
            try {
                const data = readPixels(image)
                if (data) {
                    tone = toneFromPixels(data)
                    store(src, tone)
                }
            } catch {
                // 캔버스 보안 오류는 연회색 유지
                memory.set(src, tone)
            }
            settle(tone)
        }
        image.onerror = () => {
            pending.delete(src)
            memory.set(src, FALLBACK_LIGHT)
            settle(FALLBACK_LIGHT)
        }
        image.src = src
    })
    pending.set(src, promise)
    return promise
}

// 커버 주소 → 머리 색. ready가 false인 동안은 연회색이고, 색이 오면 머리가 240ms로 전환
export default function useCoverTone(url) {
    const [loaded, setLoaded] = useState({ url: null, tone: null })
    const tone = (loaded.url === url ? loaded.tone : null) ?? cachedCoverTone(url)
    const known = Boolean(tone)

    // 그린 시점에 몰랐으면 효과에서 캐시를 다시 보지 않고 받아 옴. 그 사이 다른 곳(디깅 첫 카드 미리 계산 등)이
    // 계산을 끝냈어도 캐시된 값으로 바로 풀려 다시 그림(그대로 두면 다음 렌더까지 연회색에 머묾)
    useEffect(() => {
        if (known) return undefined
        let active = true
        loadCoverTone(url).then((next) => {
            if (active) setLoaded({ url, tone: next })
        })
        return () => {
            active = false
        }
    }, [url, known])

    return { tone: tone ?? FALLBACK_LIGHT, ready: known }
}
