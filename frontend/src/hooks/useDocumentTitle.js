import { useEffect } from 'react'
import { SITE_NAME } from '../brand'

const DEFAULT_TITLE = `${SITE_NAME} - 음악 커뮤니티`

// 화면마다 탭·방문 기록·스크린리더가 구분할 수 있는 제목을 단다. 값이 없으면 기본 제목으로 돌린다.
export default function useDocumentTitle(title) {
    useEffect(() => {
        document.title = title ? `${title} · ${SITE_NAME}` : DEFAULT_TITLE
    }, [title])
}
