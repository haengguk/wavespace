import { useEffect } from 'react'
import { BELOW_MD } from '../../hooks/useMediaQuery'

// 밀기를 알려 줄 화면. 마우스로 인식되는 휴대폰 미리보기에서도 보이도록 터치 기기에 휴대폰 폭을 더함
export const SWIPE_GUIDE = `(pointer: coarse), ${BELOW_MD}`
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const KEY = 'wavespace_dig_swipe_hint'
// 카드가 나타나고(mb-fade-in) 눈이 머문 뒤 시작
const DELAY_MS = 600

// 기록을 남길 수 없는 환경은 본 것으로 처리. 디깅할 때마다 되풀이되는 일 방지
const seen = () => {
    try {
        return localStorage.getItem(KEY) !== null
    } catch {
        return true
    }
}
const markSeen = () => {
    try {
        localStorage.setItem(KEY, '1')
        return true
    } catch {
        return false
    }
}

/**
 * 기기마다 디깅 카드를 처음 볼 때 한 번, 앞 카드가 좌우로 밀렸다 돌아오며 밀기를 알림. 움직임은 index.css의 [data-hint].
 * 어디든 누르거나 키를 치면 바로 멈추고, 움직이기 전에 멈췄으면 다음 디깅에서 보임.
 */
export default function useSwipeHint(rootRef) {
    useEffect(() => {
        const root = rootRef.current
        const matches = (query) => window.matchMedia(query).matches
        if (!root || !matches(SWIPE_GUIDE) || matches(REDUCED_MOTION) || seen()) return undefined

        const timer = window.setTimeout(() => {
            if (markSeen()) root.setAttribute('data-hint', '')
        }, DELAY_MS)
        // 밀려 있던 자리를 남긴 채 애니메이션만 떼고 다시 그려, 카드의 평소 스프링으로 제자리까지 이어서 복귀
        const stop = () => {
            window.clearTimeout(timer)
            const front = root.hasAttribute('data-hint') && root.querySelector('[data-front]')
            if (!front) return
            front.style.transform = getComputedStyle(front).transform
            front.style.transition = 'none'
            root.removeAttribute('data-hint')
            front.getBoundingClientRect()
            front.style.transition = ''
            front.style.transform = ''
        }
        // 라벨과 뒤 카드의 끝도 올라오므로 앞 카드 자신의 끝만
        const onEnd = (event) => {
            if (event.target.hasAttribute('data-front')) root.removeAttribute('data-hint')
        }
        window.addEventListener('pointerdown', stop, true)
        window.addEventListener('keydown', stop, true)
        root.addEventListener('animationend', onEnd)
        return () => {
            window.clearTimeout(timer)
            window.removeEventListener('pointerdown', stop, true)
            window.removeEventListener('keydown', stop, true)
            root.removeEventListener('animationend', onEnd)
            root.removeAttribute('data-hint')
        }
    }, [rootRef])
}
