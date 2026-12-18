// 회원이 쓴 글 속 주소 찾기. http(s)나 www.로 시작하는 것만 주소로 봄
const CANDIDATE = /(?:https?:\/\/|www\.)[^\s<>"'`{}|\\^]+/gi
const END_MARK = /[.,!?;:~…“”‘’。、，！？；：]$/
const CLOSERS = { ')': '(', ']': '[', '」': '「', '』': '『', '》': '《', '〉': '〈' }
// 주소에 바로 붙여 쓴 조사('…/abc를', '…/abc)에서'). 구분 글자 뒤의 한글('/wiki/비틀즈')은 주소의 일부
const PARTICLE = /([A-Za-z0-9)\]」』》〉])[ㄱ-ㆎ가-힣]+$/

const count = (text, char) => text.split(char).length - 1

// 문장 부호, 짝이 맞지 않는 닫는 괄호, 조사를 주소 끝에서 덜어 냄
function trimUrl(raw) {
    let url = raw
    for (;;) {
        const last = url.at(-1)
        if (END_MARK.test(url)) url = url.slice(0, -1)
        else if (CLOSERS[last] && count(url, last) > count(url, CLOSERS[last])) url = url.slice(0, -1)
        else if (PARTICLE.test(url)) url = url.replace(PARTICLE, '$1')
        else return url
    }
}

function parseUrl(text) {
    try {
        const url = new URL(/^www\./i.test(text) ? `https://${text}` : text)
        // 'https://google.com@evil.com'처럼 앞부분으로 다른 사이트를 흉내 낸 주소는 링크로 만들지 않음
        return url.hostname.includes('.') && !url.username && !url.password ? url : null
    } catch {
        return null
    }
}

// 글을 [{ text, href? }] 조각으로 나눔. 이어 붙이면 원문과 같음
export function splitLinks(text) {
    const parts = []
    let from = 0
    for (const match of (text ?? '').matchAll(CANDIDATE)) {
        if (/[A-Za-z0-9]/.test(text[match.index - 1] ?? '')) continue
        const shown = trimUrl(match[0])
        const url = parseUrl(shown)
        if (!url) continue
        if (match.index > from) parts.push({ text: text.slice(from, match.index) })
        parts.push({ text: shown, href: url.href })
        from = match.index + shown.length
    }
    if (from < (text ?? '').length) parts.push({ text: text.slice(from) })
    return parts
}

const YOUTUBE_HOST = /^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/
const VIDEO_ID = /^[\w-]{11}$/

// 시작 시각 't=90', 't=90s', 't=1h2m3s'를 초로
function secondsOf(value) {
    const [, h = 0, m = 0, s = 0] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value ?? '') ?? []
    return Number(h) * 3600 + Number(m) * 60 + Number(s)
}

// YouTube 영상 주소면 { id, start }, 아니면 null. 재생목록(list)은 무시하고 그 영상만
export function youtubeVideo(href) {
    const url = parseUrl(href)
    if (!url) return null
    const host = url.hostname.toLowerCase()
    const [kind, second] = url.pathname.split('/').filter(Boolean)
    let id
    if (host === 'youtu.be') id = kind
    else if (YOUTUBE_HOST.test(host)) id = kind === 'watch' ? url.searchParams.get('v') : ['shorts', 'embed', 'live', 'v'].includes(kind) ? second : undefined
    if (!id || !VIDEO_ID.test(id)) return null
    return { id, start: secondsOf(url.searchParams.get('t') ?? url.searchParams.get('start')) }
}

// 글에서 처음 나오는 YouTube 영상
export function firstVideo(text) {
    for (const { href } of splitLinks(text)) {
        const video = href && youtubeVideo(href)
        if (video) return video
    }
    return null
}
