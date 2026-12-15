import { useState } from 'react'
import { Music } from 'lucide-react'

// 흰 커버가 흰 바탕에 묻히지 않게 하는 안쪽 윤곽선. 안쪽 box-shadow(ring-inset)는 img의 그림 밑에 깔려 보이지 않아 outline으로 그림 위에 그림
const EDGE = 'outline outline-1 outline-offset-[-1px] outline-black/[0.08]'

// priority: 첫 화면의 가장 큰 이미지(머리 커버)만 지연 로딩 없이 먼저 받음. 64px 이하는 목록 썸네일이라 반경·그림자를 줄임
// shadow: 색 머리 위 커버처럼 그림자를 따로 정할 때
export default function CoverArt({ src, alt = '', size, priority = false, shadow, className = '' }) {
    const [failedSrc, setFailedSrc] = useState(null)
    const style = size ? { width: size, height: size } : undefined
    const small = size && size <= 64
    const shape = small ? 'rounded-md' : 'rounded-[10px]'
    if (!src || failedSrc === src) {
        const decorative = alt === ''
        return (
            <div
                {...(decorative ? { 'aria-hidden': 'true' } : { role: 'img', 'aria-label': alt })}
                style={style}
                className={`flex aspect-square shrink-0 items-center justify-center ${shape} bg-mb-surface-2 text-mb-text-2 ${EDGE} ${className}`}
            >
                <Music className="h-1/3 w-1/3" aria-hidden="true" />
            </div>
        )
    }
    return (
        <img
            src={src}
            alt={alt}
            style={style}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : undefined}
            decoding={priority ? undefined : 'async'}
            onError={() => setFailedSrc(src)}
            className={`aspect-square shrink-0 ${shape} bg-mb-surface-2 object-cover ring-1 ring-black/[0.06] ${EDGE} ${shadow ?? (small ? 'shadow-[0_1px_2px_rgba(0,0,0,0.08)]' : 'shadow-[0_1px_2px_rgba(0,0,0,0.06),0_14px_36px_-10px_rgba(0,0,0,0.28)]')} ${className}`}
        />
    )
}
