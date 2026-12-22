import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import INDEX_HTML from '../../index.html?raw'

const indexDocument = () => new DOMParser().parseFromString(INDEX_HTML, 'text/html')

// index.html의 시작 화면과 루트를 그대로 옮겨 실제 마크업 기준으로 확인
const mountShell = ({ rootContent = false } = {}) => {
    const source = indexDocument()
    document.body.replaceChildren(
        document.importNode(source.getElementById('root'), true),
        document.importNode(source.getElementById('boot-splash'), true),
    )
    if (rootContent) document.getElementById('root').append(document.createElement('main'))
    return document.getElementById('boot-splash')
}

// 모듈 상태(예약된 타이머)가 테스트마다 새로 시작하도록 매번 다시 불러옴
const loadModule = async () => {
    vi.resetModules()
    return import('./bootSplash')
}

describe('bootSplash', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        document.body.replaceChildren()
    })

    it('main.jsx와 App이 함께 예약해도 타이머는 하나이고 상한 뒤 시작 화면을 걷어 냄', async () => {
        const splash = mountShell({ rootContent: true })
        const { scheduleBootSplashFallback } = await loadModule()

        scheduleBootSplashFallback()
        scheduleBootSplashFallback()
        expect(vi.getTimerCount()).toBe(1)

        await vi.advanceTimersByTimeAsync(4500)
        expect(splash).toHaveAttribute('data-hiding')
        await vi.advanceTimersByTimeAsync(1000)
        expect(document.getElementById('boot-splash')).toBeNull()
    })

    it('앱이 아무것도 그리지 못했으면 빈 화면 대신 시작 화면을 남겨 실패 안내에 맡김', async () => {
        const splash = mountShell()
        const { scheduleBootSplashFallback } = await loadModule()

        scheduleBootSplashFallback()
        await vi.advanceTimersByTimeAsync(4500)

        expect(splash).not.toHaveAttribute('data-hiding')
    })

    it('이미 걷는 중이면 다시 예약하지 않음', async () => {
        mountShell({ rootContent: true })
        const { hideBootSplash, scheduleBootSplashFallback } = await loadModule()

        hideBootSplash()
        const pending = vi.getTimerCount()
        scheduleBootSplashFallback()

        expect(vi.getTimerCount()).toBe(pending)
    })

    it('첫 화면 등장은 시작 화면이 흐려지기 시작할 때 한 번 부름', async () => {
        mountShell({ rootContent: true })
        const { afterBootSplash, hideBootSplash } = await loadModule()
        const start = vi.fn()

        afterBootSplash(start)
        expect(start).not.toHaveBeenCalled()

        hideBootSplash()
        // 글꼴 대기(최대 400ms) 뒤 흐려지기 시작
        await vi.advanceTimersByTimeAsync(400)
        expect(start).toHaveBeenCalledTimes(1)
        await vi.advanceTimersByTimeAsync(6000)
        expect(start).toHaveBeenCalledTimes(1)
    })

    it('시작 화면이 없으면 바로 부르고, 끝내 걷히지 않아도 상한 뒤에는 부름', async () => {
        const { afterBootSplash } = await loadModule()
        const now = vi.fn()
        afterBootSplash(now)
        expect(now).toHaveBeenCalledTimes(1)

        mountShell()
        const late = vi.fn()
        afterBootSplash(late)
        await vi.advanceTimersByTimeAsync(4900)
        expect(late).toHaveBeenCalledTimes(1)
    })
})

describe('index.html 부팅 실패 안내', () => {
    const runInlineScript = () => {
        const inline = [...indexDocument().querySelectorAll('body script:not([type])')]
        expect(inline).toHaveLength(1)
        new Function(inline[0].textContent)()
    }

    const failModule = (src) => {
        const script = document.createElement('script')
        script.type = 'module'
        script.src = src
        document.body.append(script)
        script.dispatchEvent(new Event('error'))
    }

    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        document.body.replaceChildren()
    })

    it('앱이 10초 안에 뜨지 않으면 시작 화면에 안내와 새로고침 단추를 보여 줌', async () => {
        const splash = mountShell()
        runInlineScript()
        const reload = document.getElementById('boot-reload')
        expect(reload).not.toBeVisible()
        expect(document.getElementById('boot-fail-text')).toBeEmptyDOMElement()

        await vi.advanceTimersByTimeAsync(9999)
        expect(splash).not.toHaveAttribute('data-failed')

        await vi.advanceTimersByTimeAsync(1)
        expect(splash).toHaveAttribute('data-failed')
        expect(splash).not.toHaveAttribute('role')
        expect(document.getElementById('boot-fail-text')).toHaveAttribute('role', 'alert')
        expect(document.getElementById('boot-fail-text')).toHaveTextContent('화면을 불러오지 못했습니다. 새로고침해 주세요.')
        expect(reload).toBeVisible()
        expect(reload).toHaveTextContent('새로고침')
    })

    it('엔트리 모듈을 받지 못하면 기다리지 않고 바로 안내', () => {
        const splash = mountShell()
        runInlineScript()

        failModule(`${window.location.origin}/assets/index-abc123.js`)

        expect(splash).toHaveAttribute('data-failed')
    })

    it('다른 출처가 끼워 넣은 모듈(Cloudflare 통계 등)이 막혀도 안내하지 않음', () => {
        const splash = mountShell()
        runInlineScript()

        failModule('https://static.cloudflareinsights.com/beacon.min.js/v1')

        expect(splash).not.toHaveAttribute('data-failed')
        expect(document.getElementById('boot-fail-text')).toBeEmptyDOMElement()
    })

    it('앱이 이미 시작 화면을 걷는 중이면 안내하지 않음', async () => {
        const splash = mountShell()
        runInlineScript()
        splash.setAttribute('data-hiding', '')

        await vi.advanceTimersByTimeAsync(10000)

        expect(splash).not.toHaveAttribute('data-failed')
        expect(document.getElementById('boot-fail-text')).toBeEmptyDOMElement()
    })

    it('새로고침 단추는 첫 파일들을 브라우저 저장분 대신 새로 받고, 받는 동안 다시 눌리지 않음', () => {
        const fetchMock = vi.fn(() => new Promise(() => {}))
        vi.stubGlobal('fetch', fetchMock)
        mountShell()
        document.body.insertAdjacentHTML('beforeend', `
            <link rel="modulepreload" href="/assets/vendor-abc123.js">
            <link rel="stylesheet" href="/assets/index-abc123.css">
            <link rel="icon" href="/favicon.svg">`)
        const entry = document.createElement('script')
        entry.type = 'module'
        entry.src = '/assets/index-abc123.js'
        document.body.append(entry)
        runInlineScript()
        const reload = document.getElementById('boot-reload')

        reload.click()

        expect(reload).toBeDisabled()
        expect(fetchMock.mock.calls.map(([url, options]) => [new URL(url).pathname, options]).sort()).toEqual([
            ['/assets/index-abc123.css', { cache: 'reload' }],
            ['/assets/index-abc123.js', { cache: 'reload' }],
            ['/assets/vendor-abc123.js', { cache: 'reload' }],
        ])
        vi.unstubAllGlobals()
    })

    it('스크립트를 끈 브라우저를 위한 안내를 시작 화면 안에 둠', () => {
        const noscript = indexDocument().querySelector('#boot-splash noscript')
        expect(noscript.textContent).toContain('JavaScript를 켜 주세요')
    })
})
