import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DESCRIPTION_MAX,
  TITLE_MAX,
  buildMetaTags,
  canonicalUrl,
  escapeAttribute,
  fetchOgPreview,
  parseTarget,
  sanitizeOg,
  truncateText,
} from '../../functions/_lib/og.js'

const URL_SONG = 'https://example.com/songs/123?utm=1#top'
const OG = {
  title: '좋은 노래 · 좋은 가수',
  description: '곡 · 2017 · ★ 3.4 (평가 12)',
  image: 'https://is1-ssl.mzstatic.com/image/thumb/Music/a/600x600bb.jpg',
  path: '/songs/123',
}

describe('escapeAttribute', () => {
  it('따옴표와 꺾쇠, &를 엔티티로 바꾼다', () => {
    assert.equal(escapeAttribute(`"><script>alert('x')</script>&`),
      '&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;')
  })
})

describe('buildMetaTags', () => {
  it('og·twitter·canonical 태그를 모두 만든다', () => {
    const tags = buildMetaTags(OG, URL_SONG, 'Wavespace')

    assert.match(tags, /<meta property="og:title" content="좋은 노래 · 좋은 가수">/)
    assert.match(tags, /<meta property="og:description" content="곡 · 2017 · ★ 3\.4 \(평가 12\)">/)
    assert.match(tags, /<meta property="og:image" content="https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\/Music\/a\/600x600bb\.jpg">/)
    assert.match(tags, /<meta property="og:url" content="https:\/\/example\.com\/songs\/123">/)
    assert.match(tags, /<meta property="og:type" content="website">/)
    assert.match(tags, /<meta property="og:site_name" content="Wavespace">/)
    assert.match(tags, /<meta property="og:locale" content="ko_KR">/)
    assert.match(tags, /<meta name="twitter:card" content="summary">/)
    assert.match(tags, /<link rel="canonical" href="https:\/\/example\.com\/songs\/123">/)
  })

  it('속성 값에 들어간 따옴표와 태그를 이스케이프해 속성 밖으로 나가지 못한다', () => {
    const hostile = {
      title: '"><script>alert(1)</script>',
      description: `' onload='alert(1)' <b>`,
      image: 'https://example.com/a.jpg"><img src=x onerror=alert(1)>',
      path: '/songs/1',
    }

    const tags = buildMetaTags(hostile, URL_SONG, 'Wavespace "사이트"')

    assert.doesNotMatch(tags, /<script/)
    assert.doesNotMatch(tags, /<img/)
    assert.doesNotMatch(tags, /content="[^"]*"[^>]*onload=/)
    assert.match(tags, /content="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;"/)
    assert.match(tags, /<meta property="og:site_name" content="Wavespace &quot;사이트&quot;">/)
    // 각 태그가 한 줄에 하나씩 온전히 닫혀 있다
    for (const line of tags.split('\n')) {
      assert.match(line, /^<(meta|link) [^<>]*>$/)
    }
  })

  it('이미지가 없으면 og:image를 만들지 않는다', () => {
    for (const image of [null, undefined, '', 'javascript:alert(1)', '/relative.jpg']) {
      const tags = buildMetaTags({ ...OG, image }, URL_SONG, 'Wavespace')

      assert.doesNotMatch(tags, /og:image/)
      assert.match(tags, /og:title/)
    }
  })

  it('긴 제목과 설명은 글자 수 한도에서 말줄임표로 자른다', () => {
    const tags = buildMetaTags({ ...OG, title: '가'.repeat(200), description: '나'.repeat(500) }, URL_SONG, 'Wavespace')

    assert.ok(tags.includes(`content="${'가'.repeat(TITLE_MAX)}…"`))
    assert.ok(tags.includes(`content="${'나'.repeat(DESCRIPTION_MAX)}…"`))
  })

  it('쓸 수 없는 입력이면 빈 문자열을 돌려준다', () => {
    assert.equal(buildMetaTags(null, URL_SONG, 'Wavespace'), '')
    assert.equal(buildMetaTags({ ...OG, title: '  ' }, URL_SONG, 'Wavespace'), '')
    assert.equal(buildMetaTags('문자열', URL_SONG, 'Wavespace'), '')
  })

  it('설명이 비어 있어도 태그는 만든다', () => {
    const tags = buildMetaTags({ ...OG, description: undefined }, URL_SONG, 'Wavespace')

    assert.match(tags, /<meta property="og:description" content="">/)
  })
})

describe('truncateText', () => {
  it('한도 이내면 그대로, 넘으면 자르고 줄바꿈은 공백으로 줄인다', () => {
    assert.equal(truncateText('짧은\n문구', 10), '짧은 문구')
    assert.equal(truncateText('가나다라마', 3), '가나다…')
  })

  it('이모지를 중간에서 자르지 않는다', () => {
    assert.equal(truncateText('😀😀😀😀', 2), '😀😀…')
  })

  it('문자열이 아니면 빈 문자열이다', () => {
    assert.equal(truncateText(undefined, 10), '')
    assert.equal(truncateText(42, 10), '')
  })
})

describe('sanitizeOg·canonicalUrl', () => {
  it('프로토콜 상대 경로나 http(s) 밖의 주소는 버린다', () => {
    const og = sanitizeOg({ ...OG, path: '//evil.example/x', image: 'data:image/png;base64,AAAA' })

    assert.equal(og.path, null)
    assert.equal(og.image, null)
  })

  it('경로가 없으면 요청 경로로 정식 주소를 만든다(쿼리·해시 제거)', () => {
    assert.equal(canonicalUrl({ path: null }, 'https://example.com/lists/9?x=1#y'), 'https://example.com/lists/9')
  })

  it('백엔드가 준 경로로 정식 주소를 만든다', () => {
    assert.equal(canonicalUrl({ path: '/artists/%EA%B0%80%EC%88%98' }, 'https://example.com/artists/가수?a=1'),
      'https://example.com/artists/%EA%B0%80%EC%88%98')
  })
})

describe('parseTarget', () => {
  it('숫자 번호만 받고 끝 슬래시는 허용한다', () => {
    assert.equal(parseTarget('songs', '/songs/123'), '123')
    assert.equal(parseTarget('lists', '/lists/45/'), '45')
    assert.equal(parseTarget('lists', '/lists/new'), null)
    assert.equal(parseTarget('lists', '/lists/1/edit'), null)
    assert.equal(parseTarget('songs', '/songs/0'), null)
    assert.equal(parseTarget('songs', '/songs/12a'), null)
    assert.equal(parseTarget('songs', '/songs/' + '9'.repeat(25)), null)
    assert.equal(parseTarget('songs', '/albums/123'), null)
    assert.equal(parseTarget('songs', '/songs'), null)
  })

  it('아티스트는 디코딩한 이름을 돌려준다', () => {
    assert.equal(parseTarget('artists', '/artists/%EC%95%84%EC%9D%B4%EC%9C%A0'), '아이유')
    assert.equal(parseTarget('artists', '/artists/Mr.Children'), 'Mr.Children')
    assert.equal(parseTarget('artists', '/artists/%E0%A4%A'), null)
    assert.equal(parseTarget('artists', '/artists/' + 'a'.repeat(101)), null)
    assert.equal(parseTarget('artists', '/artists/%20'), null)
  })

  it('커뮤니티 글은 숫자 번호만 받고 글쓰기 경로는 넘긴다', () => {
    assert.equal(parseTarget('board', '/board/42'), '42')
    assert.equal(parseTarget('board', '/board/write'), null)
    assert.equal(parseTarget('board', '/board'), null)
  })

  it('공연은 KOPIS ID, 세트리스트는 setlist.fm ID 모양만 받는다', () => {
    assert.equal(parseTarget('concerts', '/concerts/PF279123'), 'PF279123')
    assert.equal(parseTarget('concerts', '/concerts/PF279123/'), 'PF279123')
    assert.equal(parseTarget('concerts', '/concerts/pf279123'), null)
    assert.equal(parseTarget('concerts', '/concerts/PF' + '1'.repeat(15)), null)
    assert.equal(parseTarget('concerts', '/concerts/123'), null)
    assert.equal(parseTarget('setlists', '/setlists/6b7372f2'), '6b7372f2')
    assert.equal(parseTarget('setlists', '/setlists/6B7372F2'), null)
    assert.equal(parseTarget('setlists', '/setlists/12345'), null)
    assert.equal(parseTarget('setlists', '/setlists/' + 'a'.repeat(13)), null)
  })

  it('정해지지 않은 종류는 받지 않는다', () => {
    assert.equal(parseTarget('constructor', '/constructor/1'), null)
    assert.equal(parseTarget('posts', '/posts/1'), null)
  })
})

describe('fetchOgPreview', () => {
  const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

  it('성공하면 정리된 미리보기를 돌려주고 올바른 주소를 호출한다', async () => {
    let requested
    const fetchImpl = async (url) => {
      requested = url
      return jsonResponse(OG)
    }

    const og = await fetchOgPreview('https://api.example.com/', 'artists', '아이유 & 친구', { fetchImpl })

    assert.deepEqual(og, OG)
    assert.equal(requested, 'https://api.example.com/api/og/artists/%EC%95%84%EC%9D%B4%EC%9C%A0%20%26%20%EC%B9%9C%EA%B5%AC')
  })

  it('404와 서버 오류, 한도 초과는 null이다', async () => {
    for (const status of [404, 429, 500]) {
      const og = await fetchOgPreview('https://api.example.com', 'songs', '1', {
        fetchImpl: async () => jsonResponse({ code: 'ERR' }, status),
      })

      assert.equal(og, null)
    }
  })

  it('시간 제한을 넘기면 중단하고 null이다', async () => {
    const fetchImpl = (url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')))
    })
    const startedAt = Date.now()

    const og = await fetchOgPreview('https://api.example.com', 'songs', '1', { fetchImpl, timeoutMs: 30 })

    assert.equal(og, null)
    assert.ok(Date.now() - startedAt < 1000)
  })

  it('네트워크 오류와 JSON이 아닌 응답은 null이다', async () => {
    const failing = await fetchOgPreview('https://api.example.com', 'songs', '1', {
      fetchImpl: async () => { throw new TypeError('network') },
    })
    const notJson = await fetchOgPreview('https://api.example.com', 'songs', '1', {
      fetchImpl: async () => new Response('<html>', { status: 200 }),
    })

    assert.equal(failing, null)
    assert.equal(notJson, null)
  })

  it('제목이 없는 응답이나 기반 주소가 없거나 잘못된 설정은 null이며 호출하지 않는다', async () => {
    let calls = 0
    const fetchImpl = async () => {
      calls += 1
      return jsonResponse({ description: '제목 없음' })
    }

    assert.equal(await fetchOgPreview('https://api.example.com', 'songs', '1', { fetchImpl }), null)
    for (const base of [undefined, '', 'api.example.com', 'ftp://api.example.com']) {
      assert.equal(await fetchOgPreview(base, 'songs', '1', { fetchImpl }), null)
    }
    assert.equal(calls, 1)
  })
})
