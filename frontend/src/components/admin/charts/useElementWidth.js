import { useLayoutEffect, useState } from 'react'

// 빈 상태에서 값이 생기면 그때 붙는 요소를 재야 하므로 콜백 ref로 받은 노드를 관찰
export default function useElementWidth(node) {
    const [width, setWidth] = useState(0)
    useLayoutEffect(() => {
        if (!node) return undefined
        const observer = new ResizeObserver(() => setWidth(node.clientWidth))
        observer.observe(node)
        return () => observer.disconnect()
    }, [node])
    return node ? width : 0
}
