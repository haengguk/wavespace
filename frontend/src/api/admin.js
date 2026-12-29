import api from './axios'

// 메뉴의 처리 대기 배지용 주기 확인이라 화면 로딩 표시에서 제외
export const fetchAdminSummary = () => api.get('/api/admin/summary', { background: true }).then((response) => response.data)

// status: RECEIVED | HANDLED
export const fetchReportGroups = (status, page, size) => api
    .get('/api/admin/reports', { params: { status, page, size } })
    .then((response) => response.data)

// { targetType, targetId, action: HIDE | DISMISS, note, suspend: { days, reason } | null }
export const handleReportGroup = (payload) => api
    .post('/api/admin/reports/actions', payload)
    .then((response) => response.data)

// 신고 없이 바로 숨기기. { targetType, targetId, note }. 접수된 신고가 있으면 서버가 함께 처리
export const hideContent = (payload) => api.post('/api/admin/content/hide', payload)

// 통계 API 주소. kind: overview | trends | engagement (range 7·30·90), retention (weeks 4~12)
export const adminStatsUrl = (kind, params) => `/api/admin/stats/${kind}?${new URLSearchParams(params)}`

// 회원 목록·관리 기록은 조건이 주소에 남아 화면이 주소로 직접 불러옴(useRetainedData)
export const adminUsersUrl = (params) => `/api/admin/users?${new URLSearchParams(params)}`
export const adminUserUrl = (userId) => `/api/admin/users/${userId}`
export const adminArtistsUrl = (params) => `/api/admin/artists?${new URLSearchParams(params)}`
export const adminArtistUrl = (artistId) => `/api/admin/artists/${artistId}`
export const ADMIN_ARTIST_COVERAGE_URL = '/api/admin/artists/coverage'
// 변경 요청은 모두 바뀐 상세를 돌려줌. kind는 'photo' 또는 'banner'
export const assignArtistMedia = (artistId, kind, payload) => api
    .put(`/api/admin/artists/${artistId}/${kind}`, payload).then((response) => response.data)
export const releaseArtistMedia = (artistId, kind) => api
    .delete(`/api/admin/artists/${artistId}/${kind}`).then((response) => response.data)
export const changeArtistBannerFocus = (artistId, focusY) => api
    .patch(`/api/admin/artists/${artistId}/banner/focus`, { focusY }).then((response) => response.data)
export const adminAuditUrl = (params) => `/api/admin/audit-logs?${new URLSearchParams(params)}`

export const fetchAuditPage = (url) => api.get(url).then((response) => response.data)

// { days: 7 | 30 | null(무기한), reason }
export const suspendUser = (userId, payload) => api
    .post(`/api/admin/users/${userId}/suspension`, payload)
    .then((response) => response.data)

export const liftSuspension = (userId) => api.delete(`/api/admin/users/${userId}/suspension`)

export const revokeUserSessions = (userId, note) => api.post(`/api/admin/users/${userId}/sessions/revoke`, { note: note || null })

// 사유는 필수. 지운 사진 키와 함께 관리 기록에 남음
export const removeUserAvatar = (userId, reason) => api.post(`/api/admin/users/${userId}/avatar/remove`, { reason })

// 작업 목록·실행 기록. 수동 실행은 202로 runId만 받고 진행은 실행 하나를 다시 읽어 확인
export const ADMIN_JOBS_URL = '/api/admin/jobs'
export const adminJobRunsUrl = (job, size = 10) => `/api/admin/jobs/${job}/runs?size=${size}`
export const fetchJobRun = (runId) => api.get(`/api/admin/jobs/runs/${runId}`, { background: true }).then((response) => response.data)
export const startJobRun = (job) => api.post(`/api/admin/jobs/${job}/runs`).then((response) => response.data)
