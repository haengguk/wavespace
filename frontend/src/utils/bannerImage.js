// 배너 이미지를 16:9 비율(최대 1280x720) JPEG로 줄여 서버 2MB 제한 안에 맞춤
const MAX_WIDTH = 1280
const MAX_HEIGHT = 720
const TARGET_RATIO = 16 / 9
const JPEG_QUALITY = 0.85

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file)
        const image = new Image()
        image.onload = () => {
            URL.revokeObjectURL(url)
            resolve(image)
        }
        image.onerror = () => {
            URL.revokeObjectURL(url)
            reject(new Error('이미지 읽기 실패'))
        }
        image.src = url
    })
}

export async function prepareBannerBlob(file) {
    if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        return file
    }
    const probe = document.createElement('canvas')
    if (typeof probe.getContext !== 'function' || !probe.getContext('2d')) {
        return file
    }

    const image = await loadImage(file)
    const srcW = image.naturalWidth
    const srcH = image.naturalHeight
    if (!srcW || !srcH) return file

    let cropW = srcW
    let cropH = srcH
    if (srcW / srcH > TARGET_RATIO) {
        cropW = Math.round(srcH * TARGET_RATIO)
    } else if (srcW / srcH < TARGET_RATIO) {
        cropH = Math.round(srcW / TARGET_RATIO)
    }
    const sx = Math.floor((srcW - cropW) / 2)
    const sy = Math.floor((srcH - cropH) / 2)

    const outW = Math.min(MAX_WIDTH, cropW)
    const outH = Math.min(MAX_HEIGHT, Math.max(1, Math.round(outW / TARGET_RATIO)))

    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    const context = canvas.getContext('2d')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, outW, outH)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, sx, sy, cropW, cropH, 0, 0, outW, outH)

    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('배너 이미지 변환 실패'))),
            'image/jpeg',
            JPEG_QUALITY,
        )
    })
}
