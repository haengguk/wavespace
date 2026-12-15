const COMMONS = 'https://commons.wikimedia.org/wiki'
export const FANART_HOME = 'https://fanart.tv'
// 위키미디어가 미리 만들어 두는 표준 썸네일 폭 가운데 배경 띠에 맞는 것만
const BANNER_WIDTHS = [960, 1280, 1920]

// 표준 썸네일 크기만 요청해 위키미디어의 비표준 크기 제한에 걸리지 않게 한다.
export const commonsPhotoUrl = (fileName, width = 330) =>
    `${COMMONS}/Special:FilePath/${encodeURIComponent(fileName)}?width=${width}`

export const commonsFilePageUrl = (fileName) =>
    `${COMMONS}/File:${encodeURIComponent(fileName.replaceAll(' ', '_'))}`

const isHttps = (url) => typeof url === 'string' && /^https:\/\//i.test(url)

// Fanart.tv는 서버가 검증한 공식 CDN 주소 하나(원본 크기), 위키미디어는 파일 이름으로 썸네일 주소를 만듦
export const isFanart = (media) => media?.source === 'FANART'

export const hasArtistMedia = (media) => (isFanart(media) ? isHttps(media.url) : Boolean(media?.fileName))

// Fanart.tv 원본은 1000px(수백 KB)이라 작은 원은 같은 그림의 200px 미리보기 경로로
const FANART_PREVIEW_WIDTH = 200
const fanartPreviewUrl = (url) => url.replace(/^(https:\/\/assets\.fanart\.tv)\/fanart\//, '$1/preview/')

export const artistPhotoUrl = (photo, width = 330) => {
    if (!hasArtistMedia(photo)) return null
    if (isFanart(photo)) return width <= FANART_PREVIEW_WIDTH ? fanartPreviewUrl(photo.url) : photo.url
    return commonsPhotoUrl(photo.fileName, width)
}

// 큰 원의 원본이 뜨기 전에 먼저 보일 작은 그림. 위키미디어는 처음부터 작은 썸네일이라 없음
export const artistPhotoPreviewUrl = (photo) => (hasArtistMedia(photo) && isFanart(photo) ? fanartPreviewUrl(photo.url) : null)

export const artistBannerSrc = (banner) => {
    if (!hasArtistMedia(banner)) return null
    return isFanart(banner) ? banner.url : commonsPhotoUrl(banner.fileName, 1280)
}

// Fanart.tv 배경은 1920px 한 장뿐이라 srcSet 없음
export const artistBannerSrcSet = (banner) => {
    if (!hasArtistMedia(banner) || isFanart(banner)) return undefined
    return BANNER_WIDTHS.map((width) => `${commonsPhotoUrl(banner.fileName, width)} ${width}w`).join(', ')
}

// 자동으로 고른 배경은 사진마다 초점 정보가 없어 얼굴이 많이 오는 위쪽을 기준점으로. 관리자 지정만 저장값 사용.
// 사진 맨 위 약 120px가 상단 막대·뒤로 줄에 덮이므로 얼굴이 그 아래로 내려오게 8%
export const AUTO_BANNER_FOCUS_Y = 8
export const bannerFocusY = (banner) => (banner?.source === 'MANUAL'
    ? Math.min(100, Math.max(0, banner.focusY ?? AUTO_BANNER_FOCUS_Y))
    : AUTO_BANNER_FOCUS_Y)

// 사진을 작게 쓰는 카드·행의 크레딧. 전체 표기(링크 포함)는 아티스트 화면 머리말
export const photoCreditText = (image) => (isFanart(image)
    ? '이미지: fanart.tv'
    : `사진: ${image.author || '작성자 미상'} · ${image.license || '라이선스 확인'} · Wikimedia Commons`)
