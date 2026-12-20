import { useCallback, useRef } from 'react'

// 좋아요·팔로우·나중에 듣기처럼 켜고 끄는 단추의 공통 처리. 누른 즉시 show로 화면을 바꾸고 요청은 key마다 한 번에 하나만 보냄.
// 응답 전에 다시 누른 것은 무시하지 않고 화면에 바로 보였다가, 마지막 상태가 저장된 상태와 다르면 이어서 한 번 더 보냄.
// 서버가 누를 때마다 뒤집는 API도 있어 요청이 겹치면 결과가 어긋남
// on: 누르기 전 상태. show(next): 화면에 반영. send(next): 요청. 서버가 실제 상태(boolean)를 돌려주면 그 값을 따름.
// 저장을 마치면 마지막 상태를, 실패하면 저장된 상태로 되돌린 뒤 error를 담아 돌려줌. 진행 중에 겹쳐 누른 호출은 null
export default function useToggleQueue() {
    const runningRef = useRef(new Map())

    return useCallback(async (key, { on, show, send }) => {
        const running = runningRef.current.get(key)
        if (running) {
            running.wanted = !running.wanted
            running.show(running.wanted)
            return null
        }

        const entry = { saved: on, wanted: !on, show }
        runningRef.current.set(key, entry)
        show(entry.wanted)
        try {
            while (entry.wanted !== entry.saved) {
                const target = entry.wanted
                const result = await send(target)
                entry.saved = typeof result === 'boolean' ? result : target
                // 다른 기기에서 먼저 바꿔 두어 반대로 저장된 경우
                if (entry.saved !== target && entry.wanted === target) {
                    entry.wanted = entry.saved
                    show(entry.saved)
                }
            }
            return { on: entry.saved }
        } catch (error) {
            const reverted = entry.wanted !== entry.saved
            if (reverted) show(entry.saved)
            return { on: entry.saved, error, reverted }
        } finally {
            runningRef.current.delete(key)
        }
    }, [])
}
