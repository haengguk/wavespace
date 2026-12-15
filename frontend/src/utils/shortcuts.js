export const OPEN_SHORTCUTS_EVENT = 'wavespace:open-shortcuts'

export const openShortcutsDialog = () => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))

// 글자·기호 하나로 쓰는 단축키(/, N, ?, 디깅의 Z)를 쓸지. 음성 입력처럼 글자가 저절로 들어오는 환경에서 끌 수 있어야 함(WCAG 2.1.4)
const SINGLE_KEYS_KEY = 'wavespace_single_key_shortcuts'
const OFF = 'off'
const listeners = new Set()
// 저장소를 못 쓸 때만 채워 이번 방문에 적용
let unsaved = null

export const singleKeysEnabled = () => {
    if (unsaved !== null) return unsaved
    try {
        return localStorage.getItem(SINGLE_KEYS_KEY) !== OFF
    } catch {
        return true
    }
}

export const setSingleKeysEnabled = (on) => {
    try {
        if (on) localStorage.removeItem(SINGLE_KEYS_KEY)
        else localStorage.setItem(SINGLE_KEYS_KEY, OFF)
        unsaved = null
    } catch {
        unsaved = on
    }
    listeners.forEach((listener) => listener())
}

// storage 이벤트로 다른 탭에서 바꾼 값도 반영
export const subscribeSingleKeys = (listener) => {
    listeners.add(listener)
    window.addEventListener('storage', listener)
    return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', listener)
    }
}
