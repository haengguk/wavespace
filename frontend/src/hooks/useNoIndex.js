import { useEffect } from 'react'

// 화면이 떠 있는 동안만 검색 엔진 색인을 막는 메타를 문서에 붙임
export default function useNoIndex() {
    useEffect(() => {
        const meta = document.createElement('meta')
        meta.name = 'robots'
        meta.content = 'noindex'
        document.head.appendChild(meta)
        return () => meta.remove()
    }, [])
}
