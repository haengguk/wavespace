import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import HEADERS from '../../public/_headers?raw'
import INDEX_HTML from '../../index.html?raw'

const headerLine = (name) => HEADERS.split('\n').find((line) => line.trim().startsWith(`${name}:`))

const inlineScripts = [...INDEX_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1])

describe('Cloudflare Pages 보안 헤더', () => {
    it('index.html 인라인 스크립트마다 CSP script-src에 같은 해시가 있음', () => {
        const csp = headerLine('Content-Security-Policy-Report-Only')
        const scriptSrc = csp.split(';').find((part) => part.trim().startsWith('script-src'))

        expect(inlineScripts.length).toBeGreaterThan(0)
        for (const script of inlineScripts) {
            const hash = createHash('sha256').update(script, 'utf8').digest('base64')
            expect(scriptSrc).toContain(`'sha256-${hash}'`)
        }
    })

    it('Pages 한 줄 길이 제한(2,000자) 안', () => {
        for (const line of HEADERS.split('\n')) {
            expect(line.length).toBeLessThanOrEqual(2000)
        }
    })
})
