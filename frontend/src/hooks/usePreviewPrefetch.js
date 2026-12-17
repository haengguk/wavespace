import { useEffect } from 'react'
import { usePlayer } from '../context/playerState'

// 지금 곡(currentId)이 재생되기 시작하고 그 곡을 끝까지 받았으면 다음 곡의 미리듣기 하나(약 1MB)를 브라우저 캐시에 받아 둠.
// 지금 곡을 받는 중에 함께 받으면 느린 망에서 재생이 끊기므로 순서를 지킴.
// 오디오 요소와 같은 방식(no-cors)으로 받아 재생할 때 같은 캐시를 쓰고, 재생기는 건드리지 않음.
// 다음 곡이 바뀌거나 화면을 떠나면 중단해, 이어지는 재생 요청과 대역폭을 나눠 쓰지 않음
export default function usePreviewPrefetch(currentId, nextUrl) {
    const { subscribeProgress, getProgress, isFullyLoaded } = usePlayer()

    useEffect(() => {
        if (!currentId || !nextUrl || navigator.connection?.saveData) return undefined
        const controller = new AbortController()
        let started = false
        const check = () => {
            const { id, current } = getProgress()
            if (started || id !== currentId || current <= 0 || !isFullyLoaded()) return
            started = true
            fetch(nextUrl, { mode: 'no-cors', priority: 'low', signal: controller.signal })
                .then((response) => response.blob())
                .catch(() => {})
        }
        check()
        const unsubscribe = subscribeProgress(check)
        return () => {
            unsubscribe()
            controller.abort()
        }
    }, [currentId, nextUrl, subscribeProgress, getProgress, isFullyLoaded])
}
