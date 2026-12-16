import { vi } from 'vitest'

// 레이아웃이 없는 jsdom에서 문서 스크롤 흉내. bodyTop은 문서 맨 위에서 요소까지의 거리로, 모든 요소가 같은 자리에 있는 것으로 봄.
// 부드러운 이동도 바로 끝난 것으로 처리하고 이동 요청을 calls에 기록
export function mockPageScroll({ bodyTop }) {
    const calls = []
    let y = 0
    const spies = [
        vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y),
        vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(10000),
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, bodyTop - y, 0, 0)),
        vi.spyOn(window, 'scrollTo').mockImplementation((first, second) => {
            const request = typeof first === 'object' ? first : { top: second }
            calls.push(request)
            y = request.top
            window.dispatchEvent(new Event('scroll'))
        }),
    ]
    return { calls, restore: () => spies.forEach((spy) => spy.mockRestore()) }
}
