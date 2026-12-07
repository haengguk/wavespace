import { SITE_NAME } from '../../src/brand.js'
import { buildMetaTags, fetchOgPreview, pageTitle, parseTarget } from './og.js'

// 미리보기를 붙이지 못하는 모든 경우(설정 없음·시간 초과·404·제한·장애)는 원본 index.html을 그대로 돌려줌(fail open).
export async function withOgMeta(context, kind) {
  const { request, env } = context
  const url = new URL(request.url)
  const id = parseTarget(kind, url.pathname)
  if (id === null) return context.next()

  // 원본 페이지와 미리보기 조회를 동시에 시작해 조회 지연이 페이지 응답에 더해지지 않게 함
  const [page, og] = await Promise.all([
    context.next(withoutValidators(request)),
    fetchOgPreview(env.OG_API_BASE, kind, id),
  ])
  if (og === null || !isHtmlPage(page)) return page

  try {
    return rewrite(page, og, url)
  } catch {
    return page
  }
}

// 본문이 요청마다 달라지므로 조건부 요청(304)이 원본 asset에 걸리지 않게 검증 헤더를 뺌
function withoutValidators(request) {
  const headers = new Headers(request.headers)
  headers.delete('If-None-Match')
  headers.delete('If-Modified-Since')
  return new Request(request, { headers })
}

function isHtmlPage(response) {
  return response.status === 200 && (response.headers.get('Content-Type') ?? '').includes('text/html')
}

function rewrite(page, og, url) {
  const tags = buildMetaTags(og, url, SITE_NAME)
  if (tags === '') return page

  // index.html의 기본 og·twitter·canonical은 지우고 대상별 값으로 교체. 같은 속성이 두 번 나오면 크롤러마다 읽는 쪽이 달라짐
  const rewritten = new HTMLRewriter()
    .on('title', { element: (element) => element.setInnerContent(pageTitle(og, SITE_NAME)) })
    .on('meta[name="description"]', {
      element: (element) => {
        if (og.description !== '') element.setAttribute('content', og.description)
      },
    })
    .on('meta[property^="og:"]', { element: (element) => element.remove() })
    .on('meta[name^="twitter:"]', { element: (element) => element.remove() })
    .on('link[rel="canonical"]', { element: (element) => element.remove() })
    .on('head', { element: (element) => element.append(tags, { html: true }) })
    .transform(page)

  // 본문이 바뀌었으므로 원본의 ETag·길이는 쓰지 않음
  const headers = new Headers(rewritten.headers)
  headers.delete('ETag')
  headers.delete('Content-Length')
  return new Response(rewritten.body, { status: rewritten.status, statusText: rewritten.statusText, headers })
}
