import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

// 메일 링크의 ?token= 값을 한 번 읽고 주소창에서 곧바로 지움(방문 기록·공유·Referer로 새지 않도록).
// 라우터의 location은 주소창을 지워도 유지되므로 재렌더·개발 모드 이중 실행에서도 값이 남음
export default function useUrlToken() {
    const location = useLocation()
    const [token] = useState(() => new URLSearchParams(location.search).get('token')?.trim() ?? '')

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        if (!params.has('token')) return
        params.delete('token')
        const query = params.toString()
        window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
        )
    }, [])

    return token
}
