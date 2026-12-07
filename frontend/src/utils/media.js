// API는 R2 객체 키만 주므로 공개 주소는 빌드 때 정한 기준 주소를 붙여 만듦. 비어 있으면 사진 기능 전체를 숨김
const MEDIA_BASE_URL = (import.meta.env.VITE_MEDIA_BASE_URL || '').trim().replace(/\/+$/, '')

export const mediaEnabled = MEDIA_BASE_URL !== ''

export const mediaUrl = (path) => (mediaEnabled && path ? `${MEDIA_BASE_URL}/${path}` : null)
