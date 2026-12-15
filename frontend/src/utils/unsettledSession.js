import { expectsSession } from './sessionHint'

// 로그인해 있던 기기인데 세션 유무를 아직 모르는 상태(확인 중이거나 서버에 닿지 못함).
// 로그아웃된 것으로 보이지 않도록 로그인 단추·랜딩 대신 중립 표시를 쓰는 기준
export const isSessionUnsettled = ({ loading, status }) => (loading || status === 'offline') && expectsSession()
