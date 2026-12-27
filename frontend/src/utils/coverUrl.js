// iTunes 커버 주소의 끝(/100x100bb.jpg). 앞쪽의 원본 파일 이름에도 크기나 확장자가 들어갈 수 있어 끝부분만 교체
const COVER_TAIL = /\/\d+x\d+bb\.(?:jpe?g|png|webp)$/i

// WebP가 JPEG의 절반 이하 용량이면서 Apple 서버에 대부분 만들어져 있는 크기.
// 그 밖의 크기는 처음 요청할 때 WebP를 새로 만드느라 0.4초쯤 늦고, 200px 이하는 줄어드는 용량도 작아 JPEG 유지
const WEBP_SIZES = new Set([300, 400, 600])

// 화면에 그릴 크기의 커버 주소. 커버 주소가 아니면 그대로, 값이 없으면 undefined
export const coverAt = (url, px) => url?.replace(COVER_TAIL, `/${px}x${px}bb.${WEBP_SIZES.has(px) ? 'webp' : 'jpg'}`)
