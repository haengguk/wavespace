// 검색 팔레트 상태는 Navbar가 가지므로 다른 화면은 이벤트로 열기 요청
export const OPEN_SEARCH_EVENT = 'wavespace:open-search'

export const openSearchPalette = () => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))
