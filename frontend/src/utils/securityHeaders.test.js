import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { describe, expect, it } from 'vitest'
import HEADERS from '../../public/_headers?raw'
import INDEX_HTML from '../../index.html?raw'

// 테스트 설정(css: false)은 CSS를 빈 모듈로 바꾸므로 원문을 직접 읽음. jsdom 환경의 import.meta.url은 file 주소가 아니라 프로젝트 루트 기준
const PRETENDARD_CSS = readFileSync(resolve(cwd(), 'src/pretendard.css'), 'utf8')
const FONTS_DIR = resolve(cwd(), 'public/fonts')

const headerLine = (name) => HEADERS.split('\n').find((line) => line.trim().startsWith(`${name}:`))

const policyOf = (name) => Object.fromEntries(headerLine(name).split(`${name}:`)[1].split(';')
    .map((part) => part.trim().split(/\s+/)).map(([key, ...values]) => [key, values.join(' ')]))

// 경로 줄과 그 아래 들여 쓴 헤더 줄을 규칙 단위로 묶음
const headerRules = () => {
    const rules = []
    for (const line of HEADERS.split('\n')) {
        if (!line.trim() || line.trim().startsWith('#')) continue
        if (/^\s/.test(line)) rules.at(-1).headers.push(line.trim())
        else rules.push({ path: line.trim(), headers: [] })
    }
    return rules
}

const inlineScripts = [...INDEX_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1])

describe('Cloudflare Pages 보안 헤더', () => {
    it('index.html 인라인 스크립트마다 CSP script-src에 같은 해시가 있음', () => {
        const policies = ['Content-Security-Policy', 'Content-Security-Policy-Report-Only'].map(policyOf)

        expect(inlineScripts.length).toBeGreaterThan(0)
        for (const script of inlineScripts) {
            const hash = createHash('sha256').update(script, 'utf8').digest('base64')
            for (const policy of policies) expect(policy['script-src']).toContain(`'sha256-${hash}'`)
        }
    })

    it('강제 정책은 스크립트와 자원 주소를 타지 않는 지시어뿐이고 보고 정책에도 같은 값', () => {
        const enforced = policyOf('Content-Security-Policy')

        expect(Object.keys(enforced).sort()).toEqual(['base-uri', 'form-action', 'frame-ancestors', 'object-src', 'script-src'])
        expect(enforced['script-src']).not.toMatch(/unsafe-|\*/)
        expect(policyOf('Content-Security-Policy-Report-Only')).toMatchObject(enforced)
    })

    it('위키미디어 사진이 옮겨 가는 호스트까지 img-src에 있음', () => {
        const hosts = policyOf('Content-Security-Policy-Report-Only')['img-src'].split(' ')

        expect(hosts).toEqual(expect.arrayContaining(['https://commons.wikimedia.org', 'https://thumb.wikimedia.org', 'https://upload.wikimedia.org']))
    })

    it('곡 영상 썸네일 호스트가 img-src에, 플레이어 호스트가 frame-src에 있음', () => {
        const policy = policyOf('Content-Security-Policy-Report-Only')

        expect(policy['img-src'].split(' ')).toContain('https://i.ytimg.com')
        expect(policy['frame-src']).toBe('https://www.youtube.com')
    })

    it('미리 받는 미리듣기 음원의 호스트가 재생과 요청 양쪽에 허용됨', () => {
        const policy = policyOf('Content-Security-Policy-Report-Only')
        const hosts = policy['media-src'].split(' ').filter((host) => host !== "'self'")

        expect(hosts.length).toBeGreaterThan(0)
        hosts.forEach((host) => expect(policy['connect-src'].split(' ')).toContain(host))
    })

    it('음악 검색이 브라우저에서 바로 물어보는 iTunes 주소가 connect-src에 있음', () => {
        expect(policyOf('Content-Security-Policy-Report-Only')['connect-src'].split(' ')).toContain('https://itunes.apple.com')
    })

    it('Pages가 끼워 넣는 방문 통계 스크립트의 호스트가 두 정책의 script-src에 있고, 결과를 보낼 우리 주소가 connect-src에 있음', () => {
        for (const name of ['Content-Security-Policy', 'Content-Security-Policy-Report-Only']) {
            expect(policyOf(name)['script-src'].split(' ')).toContain('https://static.cloudflareinsights.com')
        }
        expect(policyOf('Content-Security-Policy-Report-Only')['connect-src'].split(' ')).toContain("'self'")
    })

    it('Pages 한 줄 길이 제한(2,000자) 안', () => {
        for (const line of HEADERS.split('\n')) {
            expect(line.length).toBeLessThanOrEqual(2000)
        }
    })

    it('1년 immutable 캐시는 주소에 내용 해시가 있는 /fonts/*·/assets/*에만', () => {
        const immutable = headerRules()
            .filter((rule) => rule.headers.some((header) => /^Cache-Control:.*immutable/i.test(header)))
            .map((rule) => rule.path)

        expect(immutable).toEqual(['/fonts/*', '/assets/*'])
    })

    it('배포 확인에 쓰는 version.json은 저장하지 않음', () => {
        expect(headerRules()).toContainEqual({ path: '/version.json', headers: ['Cache-Control: no-store'] })
    })

    // Pages는 404 응답에서 우리가 정한 캐시를 떼고 no-store를 붙임. 맨 위에 404.html을 두면 화면 주소까지 404가 됨
    it('1년 캐시 폴더에는 404.html이 있어 없는 파일이 index.html로 저장되지 않고, 화면 주소는 그대로 index.html', () => {
        for (const folder of ['fonts', 'assets']) {
            expect(existsSync(resolve(cwd(), 'public', folder, '404.html'))).toBe(true)
        }
        expect(existsSync(resolve(cwd(), 'public/404.html'))).toBe(false)
    })
})

describe('Pretendard 글꼴 조각', () => {
    const fontUrls = [...PRETENDARD_CSS.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1])

    it('/fonts/ 아래는 404 안내, 라이선스와 내용 해시 이름의 조각 폴더 하나뿐', () => {
        const entries = readdirSync(FONTS_DIR, { withFileTypes: true })

        expect(entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort()).toEqual(['404.html', 'Pretendard-LICENSE.txt'])
        expect(entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)).toEqual([expect.stringMatching(/^pretendard-[0-9a-f]{8}$/)])
    })

    it('조각 폴더 이름이 파일 내용의 해시와 같아 1년 캐시가 바뀐 글꼴을 가리지 않음', () => {
        const dir = readdirSync(FONTS_DIR, { withFileTypes: true }).find((entry) => entry.isDirectory()).name
        const files = readdirSync(resolve(FONTS_DIR, dir)).sort()
        const hash = createHash('sha256')
        for (const file of files) {
            hash.update(file)
            hash.update(readFileSync(resolve(FONTS_DIR, dir, file)))
        }
        const expected = `pretendard-${hash.digest('hex').slice(0, 8)}`

        // 글꼴 파일을 바꿨다면 폴더 이름을 expected로 바꾸고 pretendard.css 경로도 함께 갱신
        expect(dir).toBe(expected)
        expect(fontUrls).toHaveLength(files.length)
        for (const url of fontUrls) {
            expect(url).toMatch(new RegExp(`^/fonts/${expected}/PretendardVariable\\.subset\\.\\d+\\.woff2$`))
            expect(existsSync(resolve(FONTS_DIR, url.slice('/fonts/'.length)))).toBe(true)
        }
    })
})
