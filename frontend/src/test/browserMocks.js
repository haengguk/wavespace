// jsdom에 없는 브라우저 API만 흉내. 이미 구현된 것은 그대로 사용

const mediaMatches = new Map()
const mediaLists = new Set()

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function createMediaQueryList(query) {
    const listeners = new Set()
    const list = {
        media: query,
        onchange: null,
        get matches() {
            return mediaMatches.get(query) ?? false
        },
        addEventListener: (type, listener) => { if (type === 'change') listeners.add(listener) },
        removeEventListener: (type, listener) => { if (type === 'change') listeners.delete(listener) },
        // Safari 옛 API를 쓰는 코드 대비
        addListener: (listener) => listeners.add(listener),
        removeListener: (listener) => listeners.delete(listener),
        dispatchEvent: () => true,
        notify() {
            const event = { matches: list.matches, media: query }
            listeners.forEach((listener) => listener(event))
            list.onchange?.(event)
        },
    }
    mediaLists.add(list)
    return list
}

// 미디어 쿼리 결과 지정. 이미 만들어진 목록에는 change 이벤트 전달
export function setMediaMatches(query, matches) {
    mediaMatches.set(query, matches)
    mediaLists.forEach((list) => { if (list.media === query) list.notify() })
}

export function setReducedMotion(on) {
    setMediaMatches(REDUCED_MOTION, on)
}

export function resetMediaQueries() {
    mediaMatches.clear()
    mediaLists.clear()
}

class NoopObserver {
    constructor(callback, options = {}) {
        this.callback = callback
        this.root = options.root ?? null
        this.rootMargin = options.rootMargin ?? '0px'
        this.thresholds = [].concat(options.threshold ?? 0)
    }

    observe() {}

    unobserve() {}

    disconnect() {}

    takeRecords() {
        return []
    }
}

// Node의 BroadcastChannel은 워커끼리도 이어져 동시에 도는 다른 테스트 파일의 알림까지 받음. 같은 파일 안에서만 오가는 채널로 대체
const openChannels = new Set()

class LocalBroadcastChannel extends EventTarget {
    constructor(name) {
        super()
        this.name = name
        openChannels.add(this)
    }

    postMessage(data) {
        openChannels.forEach((channel) => {
            if (channel === this || channel.name !== this.name) return
            queueMicrotask(() => {
                if (openChannels.has(channel)) channel.dispatchEvent(new MessageEvent('message', { data }))
            })
        })
    }

    close() {
        openChannels.delete(this)
    }
}

function defineIfMissing(target, name, value) {
    if (typeof target[name] === 'undefined') {
        Object.defineProperty(target, name, { value, writable: true, configurable: true })
    }
}

// CSS.escape 명세의 식별자 이스케이프 규칙 축약판
function cssEscape(value) {
    const text = String(value)
    return Array.from(text).map((char, index) => {
        const code = char.codePointAt(0)
        if (code === 0) return '�'
        if ((code >= 0x1 && code <= 0x1f) || code === 0x7f) return `\\${code.toString(16)} `
        if (index === 0 && /[0-9]/.test(char)) return `\\${code.toString(16)} `
        if (index === 1 && /[0-9]/.test(char) && text[0] === '-') return `\\${code.toString(16)} `
        if (index === 0 && char === '-' && text.length === 1) return `\\${char}`
        if (code >= 0x80 || /[-_0-9A-Za-z]/.test(char)) return char
        return `\\${char}`
    }).join('')
}

export function installBrowserMocks() {
    window.matchMedia = (query) => createMediaQueryList(query)
    window.scrollTo = () => {}
    globalThis.BroadcastChannel = LocalBroadcastChannel

    defineIfMissing(window, 'ResizeObserver', NoopObserver)
    defineIfMissing(window, 'IntersectionObserver', NoopObserver)

    if (typeof window.CSS === 'undefined') {
        defineIfMissing(window, 'CSS', {})
    }
    defineIfMissing(window.CSS, 'escape', cssEscape)

    defineIfMissing(Element.prototype, 'scrollIntoView', function scrollIntoView() {})

    // Radix Select가 포인터 조작 중 부르는 함수
    defineIfMissing(Element.prototype, 'hasPointerCapture', function hasPointerCapture() { return false })
    defineIfMissing(Element.prototype, 'setPointerCapture', function setPointerCapture() {})
    defineIfMissing(Element.prototype, 'releasePointerCapture', function releasePointerCapture() {})

    if (typeof window.HTMLDialogElement !== 'undefined') {
        const dialogProto = window.HTMLDialogElement.prototype
        defineIfMissing(dialogProto, 'showModal', function showModal() {
            this.setAttribute('open', '')
        })
        defineIfMissing(dialogProto, 'show', function show() {
            this.setAttribute('open', '')
        })
        defineIfMissing(dialogProto, 'close', function close(returnValue) {
            if (!this.hasAttribute('open')) return
            if (returnValue !== undefined) this.returnValue = String(returnValue)
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        })
    }
}
