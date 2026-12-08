import { useState } from 'react'
import { mediaUrl } from '../../utils/media'

// index.css의 10쌍 고대비 아바타 데이터 색(--mb-avatar-*)
const TONES = ['blue', 'violet', 'pink', 'orange', 'amber', 'green', 'teal', 'cyan', 'rose', 'indigo']

const toneFor = (name) => {
    let hash = 0
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) >>> 0
    }
    return TONES[hash % TONES.length]
}

const initialOf = (name) => {
    const trimmed = typeof name === 'string' ? name.trim() : ''
    if (!trimmed) return ''
    return Array.from(trimmed)[0].toUpperCase()
}

// 이름이 없을 때만 쓰는 기본 실루엣
function Silhouette() {
    return (
        <svg viewBox="0 0 64 64" aria-hidden="true" className="absolute inset-0 h-full w-full">
            <circle cx="32" cy="25" r="11.5" fill="var(--mb-input-border)" />
            <path d="M9 64c0-13.8 10.3-24 23-24s23 10.2 23 24z" fill="var(--mb-input-border)" />
        </svg>
    )
}

// size가 null이면 className 너비를 따르는 정사각 원(격자 타일용).
// 사진이 없거나 실패하면 이름 해시 색상의 모노그램을, 이름이 없으면 기본 실루엣을 표시.
// photoUrl: 회원 사진 저장소가 아닌 외부 사진(아티스트 위키미디어 사진) 주소. title은 사진 크레딧 표기용
export default function Avatar({ name = '', path = null, photoUrl = null, title, size = 40, className = '' }) {
    const sized = typeof size === 'number'
    const src = photoUrl ?? mediaUrl(path)
    const [failedSrc, setFailedSrc] = useState(null)
    const showPhoto = src !== null && failedSrc !== src
    const initial = initialOf(name)
    const tone = initial ? toneFor(name.trim()) : null
    const containerStyle = {
        ...(sized ? { width: size, height: size } : {}),
        ...(tone
            ? { backgroundColor: `var(--mb-avatar-${tone})`, color: `var(--mb-avatar-${tone}-ink)` }
            : {}),
    }
    const fontSize = sized ? Math.max(11, Math.round(size * 0.42)) : undefined

    return (
        <span
            aria-hidden="true"
            title={title}
            style={Object.keys(containerStyle).length > 0 ? containerStyle : undefined}
            className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-inset ring-black/[0.06] ${tone ? '' : 'bg-mb-border'} ${sized ? '' : 'aspect-square'} ${className}`}
        >
            {initial ? (
                <span
                    data-initial={initial}
                    style={fontSize ? { fontSize } : undefined}
                    className={`mb-avatar-initial select-none font-semibold leading-none ${sized ? '' : 'text-xl'}`}
                />
            ) : (
                <Silhouette />
            )}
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
