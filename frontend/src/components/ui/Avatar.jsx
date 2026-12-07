import { useState } from 'react'
import { mediaUrl } from '../../utils/media'

// 사진이 없을 때의 기본 얼굴. 연회색 원 안의 상반신 실루엣이고 어깨는 원 테두리에서 잘림
function Silhouette() {
    return (
        <svg viewBox="0 0 64 64" aria-hidden="true" className="absolute inset-0 h-full w-full">
            <circle cx="32" cy="25" r="11.5" fill="var(--mb-input-border)" />
            <path d="M9 64c0-13.8 10.3-24 23-24s23 10.2 23 24z" fill="var(--mb-input-border)" />
        </svg>
    )
}

// size가 null이면 className 너비를 따르는 정사각 원(격자 타일용).
// 사진은 실루엣 위에 겹쳐 그려 불러오는 동안과 실패했을 때 실루엣이 그대로 보임. name은 호출부 호환용으로만 받음
// photoUrl: 회원 사진 저장소가 아닌 외부 사진(아티스트 위키미디어 사진) 주소. title은 사진 크레딧 표기용
export default function Avatar({ path = null, photoUrl = null, title, size = 40, className = '' }) {
    const sized = typeof size === 'number'
    const src = photoUrl ?? mediaUrl(path)
    const [failedSrc, setFailedSrc] = useState(null)
    const showPhoto = src !== null && failedSrc !== src
    return (
        <span
            aria-hidden="true"
            title={title}
            style={sized ? { width: size, height: size } : undefined}
            className={`relative inline-block shrink-0 overflow-hidden rounded-full bg-mb-border ${sized ? '' : 'aspect-square'} ${className}`}
        >
            <Silhouette />
            {showPhoto && (
                <img
                    src={src}
                    alt=""
                    width={sized ? size : undefined}
                    height={sized ? size : undefined}
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedSrc(src)}
                    className="absolute inset-0 h-full w-full object-cover"
                />
            )}
        </span>
    )
}
