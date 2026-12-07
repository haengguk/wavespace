// 링크 미리보기 순수 로직. 런타임 전역(HTMLRewriter 등)에 기대지 않아 node --test로 시험 가능
import { KOPIS_ID_PATTERN, SETLIST_ID_PATTERN } from '../../src/utils/concert.js'

export const OG_TIMEOUT_MS = 1500
export const OG_LOCALE = 'ko_KR'
export const TITLE_MAX = 80
export const DESCRIPTION_MAX = 200

const NUMERIC_ID = /^[1-9][0-9]{0,17}$/
const MAX_NAME_LENGTH = 100
const ELLIPSIS = '…'

// 이 종류가 아니면 함수가 개입하지 않음. 백엔드 GET /api/og/{kind}/{id}와 같은 이름
export const NUMERIC_KINDS = ['songs', 'albums', 'lists', 'reviews', 'users', 'board']
export const NAME_KINDS = ['artists']
// 화면 라우트와 같은 정규식. 공연은 KOPIS ID, 세트리스트는 setlist.fm ID
export const PATTERN_KINDS = {
  concerts: KOPIS_ID_PATTERN,
  setlists: SETLIST_ID_PATTERN,
}

// 속성 값 안에서 따옴표를 닫거나 태그를 여는 문자를 모두 엔티티로 바꿈
export function escapeAttribute(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// 줄바꿈·제어 문자를 공백 한 칸으로 줄여 한 줄 문구로 만듦
export function cleanText(value) {
  if (typeof value !== 'string') return ''
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim()
}

// 글자 수는 코드 포인트 기준이라 이모지가 중간에 잘리지 않음
export function truncateText(value, max) {
  const chars = Array.from(cleanText(value))
  if (chars.length <= max) return chars.join('')
  return chars.slice(0, max).join('').trimEnd() + ELLIPSIS
}

function toHttpUrl(value) {
  if (typeof value !== 'string' || value === '') return null
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null
  } catch {
    return null
  }
}

// 백엔드 응답을 믿지 않고 형식을 다시 확인. 제목이 없으면 미리보기를 쓰지 않음(null)
export function sanitizeOg(data) {
  if (data === null || typeof data !== 'object') return null
  const title = truncateText(data.title, TITLE_MAX)
  if (title === '') return null
  const path = typeof data.path === 'string' && data.path.startsWith('/') && !data.path.startsWith('//')
    ? data.path
    : null
  return {
    title,
    description: truncateText(data.description, DESCRIPTION_MAX),
    image: toHttpUrl(data.image),
    path,
  }
}

export function pageTitle(og, siteName) {
  return `${og.title} · ${siteName}`
}

// 쿼리·해시를 뗀 정식 주소. 백엔드가 준 경로가 있으면 그 경로(인코딩 정규화), 없으면 요청 경로
export function canonicalUrl(og, url) {
  const request = new URL(url)
  const canonical = new URL(og.path ?? request.pathname, request.origin)
  canonical.search = ''
  canonical.hash = ''
  return canonical.href
}

function metaProperty(property, content) {
  return `<meta property="${property}" content="${escapeAttribute(content)}">`
}

// head 끝에 붙일 og·twitter·canonical 태그 문자열. 입력이 쓸 수 없으면 빈 문자열
export function buildMetaTags(og, url, siteName) {
  const safe = sanitizeOg(og)
  if (safe === null) return ''
  const canonical = canonicalUrl(safe, url)
  const tags = [
    metaProperty('og:title', safe.title),
    metaProperty('og:description', safe.description),
  ]
  if (safe.image !== null) {
    tags.push(metaProperty('og:image', safe.image))
  }
  tags.push(
    metaProperty('og:url', canonical),
    metaProperty('og:type', 'website'),
    metaProperty('og:site_name', siteName),
    metaProperty('og:locale', OG_LOCALE),
    // 커버는 정사각형, 공연 포스터는 세로형이라 summary_large_image 대신 summary
    `<meta name="twitter:card" content="summary">`,
    `<link rel="canonical" href="${escapeAttribute(canonical)}">`,
  )
  return tags.join('\n')
}

// 경로가 /{kind}/{id}(끝 슬래시 허용) 모양이고 id가 올바르면 id 문자열, 아니면 null
export function parseTarget(kind, pathname) {
  const segments = pathname.split('/')
  if (segments.length === 4 && segments[3] === '') segments.pop()
  if (segments.length !== 3 || segments[0] !== '' || segments[1] !== kind) return null
  const raw = segments[2]
  if (NUMERIC_KINDS.includes(kind)) {
    return NUMERIC_ID.test(raw) ? raw : null
  }
  if (Object.hasOwn(PATTERN_KINDS, kind)) {
    return PATTERN_KINDS[kind].test(raw) ? raw : null
  }
  if (NAME_KINDS.includes(kind)) {
    try {
      const name = decodeURIComponent(raw).trim()
      return name !== '' && Array.from(name).length <= MAX_NAME_LENGTH ? name : null
    } catch {
      return null
    }
  }
  return null
}

function normalizeBase(base) {
  if (typeof base !== 'string' || base === '') return null
  const href = toHttpUrl(base)
  return href === null ? null : href.replace(/\/+$/, '')
}

// 백엔드 호출 실패는 모두 null(원본 페이지 그대로). 시간 제한은 응답 본문 읽기까지 포함
export async function fetchOgPreview(base, kind, id, options = {}) {
  const { fetchImpl = fetch, timeoutMs = OG_TIMEOUT_MS } = options
  const origin = normalizeBase(base)
  if (origin === null) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(`${origin}/api/og/${kind}/${encodeURIComponent(id)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      // 에지 캐시. 대상이 없을 때(404)는 짧게, 제한·장애 응답은 캐시하지 않음
      cf: { cacheTtlByStatus: { '200-299': 600, '404': 60, '400-403': 0, '405-599': 0 } },
    })
    if (!response.ok) return null
    return sanitizeOg(await response.json())
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
