// 자르기 창의 위치·확대 계산과 내보내기
const OUTPUT_SIZE = 512
const JPEG_QUALITY = 0.85
export const MIN_ZOOM = 1
export const MAX_ZOOM = 4

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// 위치는 보기 창 한 변을 1로 둔 중심 이동량. 확대 1배에서 짧은 변이 창을 꽉 채우고, 사진이 창 밖으로 비지 않게 제한
export function clampOffset(offset, zoom, width, height) {
    const short = Math.min(width, height)
    const maxX = Math.max(0, (zoom * width / short - 1) / 2)
    const maxY = Math.max(0, (zoom * height / short - 1) / 2)
    return { x: clamp(offset.x, -maxX, maxX), y: clamp(offset.y, -maxY, maxY) }
}

// 보기 창에 보이는 원본 영역을 512px 이하 정사각 JPEG로. 투명 영역은 서버와 같이 흰 바탕
export function renderCrop(image, zoom, offset) {
    const width = image.naturalWidth
    const height = image.naturalHeight
    const side = Math.min(width, height) / zoom
    const sx = width / 2 - offset.x * side - side / 2
    const sy = height / 2 - offset.y * side - side / 2
    const out = Math.min(OUTPUT_SIZE, Math.round(side))
    const canvas = document.createElement('canvas')
    canvas.width = out
    canvas.height = out
    const context = canvas.getContext('2d')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, out, out)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, sx, sy, side, side, 0, 0, out, out)
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진 변환 실패'))), 'image/jpeg', JPEG_QUALITY)
    })
}
