// 화면 내용을 받는 중인지 알리는 전역 상태. 메뉴바 로고 파형이 구독
// 배경 확인(알림 개수 등)이나 자체 로딩 표시가 있는 검색 요청은 넣지 않음
const active = new Set()
const listeners = new Set()
let seq = 0

const emit = () => listeners.forEach((listener) => listener())

// 반환한 함수로 끝을 알림. 여러 번 불러도 한 번만 반영
export function startActivity() {
    const id = ++seq
    active.add(id)
    if (active.size === 1) emit()
    return () => {
        if (active.delete(id) && active.size === 0) emit()
    }
}

export function subscribeActivity(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

export const isPageBusy = () => active.size > 0
