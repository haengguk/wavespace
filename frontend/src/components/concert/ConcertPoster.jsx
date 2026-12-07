import { useState } from 'react'
import { Ticket } from 'lucide-react'

// 포스터는 기획사 저작물이라 KOPIS 주소 그대로, 자르지 않고 3:4 틀 안에 비율 유지
export default function ConcertPoster({ src, alt = '', className = '', eager = false }) {
    const [failedSrc, setFailedSrc] = useState(null)
    const [loadedSrc, setLoadedSrc] = useState(null)
    const failed = !src || failedSrc === src

    // 캐시에서 바로 뜬 이미지는 onLoad 전에 complete라 페이드 없이 표시
    const markIfComplete = (node) => {
        if (node?.complete && node.naturalWidth > 0) setLoadedSrc(src)
    }

    return (
        <div className={`relative aspect-[3/4] overflow-hidden rounded bg-mb-surface-2 ${className}`}>
            {failed ? (
                <div
                    {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': 'true' })}
                    className="flex h-full w-full items-center justify-center text-mb-text-2"
                >
                    <Ticket className="h-1/4 w-1/4" strokeWidth={1.5} aria-hidden="true" />
                </div>
            ) : (
                <img
                    ref={markIfComplete}
                    src={src}
                    alt={alt}
                    loading={eager ? 'eager' : 'lazy'}
                    decoding="async"
                    data-loaded={loadedSrc === src ? '' : undefined}
                    onLoad={() => setLoadedSrc(src)}
                    onError={() => setFailedSrc(src)}
                    className="mb-poster-img h-full w-full object-contain"
                />
            )}
        </div>
    )
}
