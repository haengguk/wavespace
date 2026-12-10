import { useSyncExternalStore } from 'react'

// 화면에 걸린 색 머리 하나의 색과, 그 머리가 아직 상단 막대 아래에 있는지. 상단 막대가 이 값으로 머리 색 ↔ 흐림 막대를 고름
const EMPTY = { owner: null, tone: null, overHead: false }

let state = EMPTY
const listeners = new Set()

const emit = () => listeners.forEach((listener) => listener())

// 화면 전환 중 두 머리가 잠깐 겹쳐도 마지막에 쓴 머리를 따름
export function setCoverHead(owner, patch) {
    const base = state.owner === owner ? state : { ...EMPTY, overHead: true }
    state = { ...base, ...patch, owner }
    emit()
}

export function clearCoverHead(owner) {
    if (state.owner !== owner) return
    state = EMPTY
    emit()
}

const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

const snapshot = () => state

export function useCoverHeadState() {
    return useSyncExternalStore(subscribe, snapshot, snapshot)
}

// 머리 색 위의 상단 막대. 막대 안 글자·hover·로고·주 버튼을 머리 글자색 체계로 바꿈
export function coverBarStyle(tone) {
    const vars = tone.vars
    return {
        ...vars,
        '--mb-text': vars['--mb-on-cover'],
        '--mb-text-2': vars['--mb-on-cover-2'],
        '--mb-surface-2': vars['--mb-on-cover-hover'],
        '--mb-surface-3': vars['--mb-on-cover-hover'],
        '--mb-accent': vars['--mb-head-btn'],
        '--mb-accent-hover': vars['--mb-head-btn'],
        '--mb-accent-ink': vars['--mb-head-btn-ink'],
        '--mb-accent-text': vars['--mb-on-cover'],
        '--mb-logo': vars['--mb-on-cover'],
    }
}
