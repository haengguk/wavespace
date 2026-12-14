import { expectsSession } from './sessionHint'

// 비로그인 첫 화면(/)은 브랜드 랜딩이고 자기 머리를 씀. 로그인 단서가 있는 기기는 세션 복구까지
// 자리표시자를 보여 주므로 그동안은 전역 머리·하단 탭 유지(대시보드로 넘어갈 때 머리 깜빡임 방지)
export const showsBrandLanding = (pathname, { user, loading }) => (
    pathname === '/' && !user && !(loading && expectsSession())
)
