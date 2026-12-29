import { useEffect, useSyncExternalStore } from 'react'

// 화면에 걸린 색 머리 하나의 색과, 그 머리가 아직 상단 막대 아래에 있는지. 상단 막대가 이 값으로 머리 색 ↔ 흐림 막대를 고름.
// overDock은 그 색이 화면 아래 떠 있는 탭바 자리까지 내려와 있는지. 탭바·미리듣기 막대의 유리 톤이 따름.
// clearBar는 사진 머리의 맨 위라 막대 바탕을 비울 때. slow는 카드를 넘길 때마다 바탕색이 천천히 바뀌는 디깅
const EMPTY = { owner: null, tone: null, overHead: false, overDock: false, clearBar: false, slow: false }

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

// 화면 아래에서 탭바(간격 12px + 높이 64px) 가운데까지
const DOCK_LINE = 44

// 색 면의 아래 끝(endRef)이 탭바 가운데보다 아래에 있는 동안만 overDock.
// 위로 한없이 넓힌 판정 구간이라, 멀리 내려갔다가 한 번에 맨 위로 돌아와도 겹침이 반드시 바뀌어 다시 알려 옴.
// root를 비우면 다른 출처의 iframe(휴대폰 미리보기 도구) 안에서 rootMargin이 무시돼, 흰 본문에서 거꾸로 어두워짐
export function useOverDock(owner, endRef) {
    useEffect(() => {
        const end = endRef.current
        if (!end || typeof IntersectionObserver === 'undefined') return undefined
        const observer = new IntersectionObserver(([entry]) => {
            setCoverHead(owner, { overDock: !entry.isIntersecting })
        }, { root: document, rootMargin: `1000000px 0px -${DOCK_LINE}px 0px` })
        observer.observe(end)
        return () => observer.disconnect()
    }, [owner, endRef])
}

// 떠 있는 탭바·미리듣기 막대가 붙일 속성. 어두운 색 면 위에서만 그 색을 머금은 어두운 유리
export function useDockGlass() {
    const { tone, overDock, slow } = useCoverHeadState()
    const dark = overDock && tone?.tone === 'dark'
    return {
        'data-tone': dark ? 'dark' : 'light',
        'data-slow': slow || undefined,
        style: dark ? { '--mb-dock-tint': tone.cover } : undefined,
    }
}

// 머리 색 위의 상단 막대. 막대 안 글자·hover·로고·주 버튼을 머리 글자색 체계로 바꿈
export function coverBarStyle(tone) {
    const vars = tone.vars
    return {
        ...vars,
        '--mb-text': vars['--mb-on-cover'],
        // 반투명 채움(검색칸·현재 메뉴) 위에서도 4.5:1이 되는 값
        '--mb-text-2': vars['--mb-on-cover-2-fill'] ?? vars['--mb-on-cover-2'],
        '--mb-surface-2': vars['--mb-on-cover-hover'],
        '--mb-surface-3': vars['--mb-on-cover-strong'] ?? vars['--mb-on-cover-hover'],
        '--mb-accent': vars['--mb-head-btn'],
        '--mb-accent-hover': 'color-mix(in srgb, var(--mb-head-btn) 88%, var(--mb-head-btn-ink))',
        '--mb-accent-ink': vars['--mb-head-btn-ink'],
        '--mb-accent-text': vars['--mb-on-cover'],
        '--mb-accent-soft': vars['--mb-on-cover-hover'],
        '--mb-surface': vars['--mb-on-cover-hover'],
        '--mb-logo': vars['--mb-on-cover'],
        // 워드마크는 이미지라 색 대신 필터. 어두운 머리에서만 흰 글자로 뒤집음
        '--mb-logo-filter': tone.tone === 'dark' ? 'brightness(0) invert(1)' : 'none',
    }
}

// 색 머리 안쪽. 막대와 같은 체계에 구분선·입력 테두리·별·누른 좋아요까지 머리 글자색으로(커버 색 위의 앰버·빨강은 대비가 모자람)
export function coverScopeStyle(tone) {
    const vars = tone.vars
    return {
        ...coverBarStyle(tone),
        '--mb-border': vars['--mb-on-cover-line'],
        '--mb-input-border': vars['--mb-on-cover-line'],
        '--mb-star': vars['--mb-on-cover'],
        '--mb-star-edge': vars['--mb-on-cover'],
        '--mb-like': vars['--mb-on-cover'],
    }
}
