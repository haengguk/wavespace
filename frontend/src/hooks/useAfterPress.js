import { useCallback, useEffect, useRef } from 'react'

// 칸을 벗어난 뒤의 처리를, 마우스를 누르는 중이면 클릭이 끝난 다음으로 미룸.
// 누르는 순간 오류가 나타나 아래 단추·체크박스가 밀리면 클릭이 빗나가는 것을 방지.
// run에는 누른 요소 전달. 키보드로 옮겨 갔으면 null
export default function useAfterPress() {
    const pressed = useRef(null)
    const waiting = useRef([])

    useEffect(() => {
        let timer
        const start = (event) => { pressed.current = event.target }
        const finish = () => {
            const target = pressed.current
            const runs = waiting.current
            pressed.current = null
            waiting.current = []
            // mouseup에 이어지는 click까지 끝난 다음
            if (runs.length > 0) timer = setTimeout(() => runs.forEach((run) => run(target)))
        }
        // 글자·링크를 끌거나 메뉴를 열면 mouseup이 오지 않을 수 있음
        const ends = ['mouseup', 'dragend', 'contextmenu']
        document.addEventListener('mousedown', start, true)
        ends.forEach((type) => document.addEventListener(type, finish, true))
        return () => {
            clearTimeout(timer)
            document.removeEventListener('mousedown', start, true)
            ends.forEach((type) => document.removeEventListener(type, finish, true))
        }
    }, [])

    return useCallback((run) => {
        if (pressed.current) waiting.current.push(run)
        else run(null)
    }, [])
}
