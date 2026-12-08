import { useState } from 'react'
import { Music } from 'lucide-react'

// priority: 첫 화면의 가장 큰 이미지(상세 히어로 커버)만 지연 로딩 없이 먼저 받음
export default function CoverArt({ src, alt = '', size, priority = false, className = '' }) {
    const [failedSrc, setFailedSrc] = useState(null)
    const style = size ? { width: size, height: size } : undefined
    if (!src || failedSrc === src) {
        const decorative = alt === ''
        return (
            <div
                {...(decorative ? { 'aria-hidden': 'true' } : { role: 'img', 'aria-label': alt })}
                style={style}
                className={`flex aspect-square shrink-0 items-center justify-center rounded bg-mb-surface-2 text-mb-text-2 ring-1 ring-inset ring-black/[0.06] ${className}`}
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
            onError={() => setFailedSrc(src)}
            className={`aspect-square shrink-0 rounded bg-mb-surface-2 object-cover ring-1 ring-black/[0.08] shadow-sm ${className}`}
        />
    )
}
