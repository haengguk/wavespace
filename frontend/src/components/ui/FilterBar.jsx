import { useRef } from 'react'
import Button from './Button'

// 흰 머리의 조건 줄(검색·세그먼트·알약 선택 상자). 좁은 화면은 한 줄을 화면 끝까지 가로로 넘기고, 넓으면 줄바꿈.
// 가로로 넘기는 칸이 알약의 초점 테두리와 눌림 영역을 위아래로 자르지 않도록 4px씩 여유를 둠.
// onReset은 걸린 조건이 있을 때만 넘김. end는 줄 오른쪽 끝(도움말 등)
export default function FilterBar({ onReset, end, className = '', children }) {
    const barRef = useRef(null)

    const reset = () => {
        // 초기화하면 이 단추가 사라져 초점이 문서 처음으로 떨어지므로 줄의 첫 단추로 이동
        barRef.current?.querySelector('button')?.focus()
        onReset()
    }

    return (
        <div ref={barRef} className={`-mx-5 -my-1 flex items-center gap-2 overflow-x-auto px-5 py-1 mb-scrollbar-none sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 ${className}`}>
            {children}
            {onReset && <Button variant="ghost" size="sm" className="shrink-0" onClick={reset}>필터 초기화</Button>}
            {end && <div className="shrink-0 sm:ml-auto">{end}</div>}
        </div>
    )
}
