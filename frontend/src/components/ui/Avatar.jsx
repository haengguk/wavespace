import { useState } from 'react'
import { avatarTone } from '../../utils/avatarTone'
import { mediaUrl } from '../../utils/media'

const initialOf = (name) => {
    const trimmed = typeof name === 'string' ? name.trim() : ''
    if (!trimmed) return ''
    return Array.from(trimmed)[0].toUpperCase()
}

// 사진이 없는 회원의 기본 그림
function Silhouette() {
    return (
        <svg viewBox="0 0 64 64" aria-hidden="true" className="absolute inset-0 h-full w-full">
            <circle cx="32" cy="25" r="11.5" fill="var(--mb-avatar-empty-ink)" />
            <path d="M9 64c0-13.8 10.3-24 23-24s23 10.2 23 24z" fill="var(--mb-avatar-empty-ink)" />
        </svg>
    )
}

// 사진을 올리지 않은 운영자의 그림. 원 안에서 양 끝이 잘리지 않도록 로고 파형 일곱 개 중 가운데 다섯 개만
const LOGO_BARS = [
    { x: 21.9, height: 24.4 },
    { x: 33.9, height: 38.2 },
    { x: 45.9, height: 57.8 },
    { x: 57.9, height: 38.2 },
    { x: 69.9, height: 24.4 },
]

function OperatorLogo() {
    return (
        <svg viewBox="0 0 100 100" aria-hidden="true" data-operator-logo="" className="absolute inset-0 h-full w-full">
            <rect width="100" height="100" fill="var(--mb-avatar-operator)" />
            {LOGO_BARS.map(({ x, height }) => (
                <rect key={x} x={x} y={50 - height / 2} width="8.2" height={height} rx="4.1" fill="#fff" />
            ))}
        </svg>
    )
}

// size가 null이면 className 너비를 따르는 정사각 원(격자 타일용).
// 사진이 없거나 실패하면 회색 기본 그림, 운영자(operator)는 로고. monogram을 켠 아티스트는 사람 그림이 밴드와 맞지 않고 회원처럼 보여 이름 해시 색의 첫 글자.
// photoUrl: 회원 사진 저장소가 아닌 외부 사진(아티스트 위키미디어 사진) 주소. previewUrl은 큰 원본이 뜨기 전에 먼저 보일 같은 그림의 작은 주소.
// title은 사진 크레딧 표기용. priority는 첫 화면 머리의 사진이라 지연 로딩 없이 바로 받음
export default function Avatar({ name = '', path = null, photoUrl = null, previewUrl = null, priority = false, monogram = false, operator = false, title, size = 40, className = '' }) {
    const sized = typeof size === 'number'
    const loading = priority ? 'eager' : 'lazy'
    const src = photoUrl ?? mediaUrl(path)
    const [failedSrc, setFailedSrc] = useState(null)
    const showPhoto = src !== null && failedSrc !== src
    const initial = monogram ? initialOf(name) : ''
    const tone = initial ? avatarTone(name.trim()) : null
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
            className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-inset ring-black/[0.06] ${tone ? '' : 'bg-[var(--mb-avatar-empty)]'} ${sized ? '' : 'aspect-square'} ${className}`}
        >
            {initial ? (
                <span
                    data-initial={initial}
                    style={fontSize ? { fontSize } : undefined}
                    className={`mb-avatar-initial select-none font-semibold leading-none ${sized ? '' : 'text-xl'}`}
                />
            ) : (
                operator ? <OperatorLogo /> : <Silhouette />
            )}
            {previewUrl && (
                <img src={previewUrl} alt="" loading={loading} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            )}
            {showPhoto && (
                <img
                    src={src}
                    alt=""
                    width={sized ? size : undefined}
                    height={sized ? size : undefined}
                    loading={loading}
                    decoding="async"
                    onError={() => setFailedSrc(src)}
                    className="absolute inset-0 h-full w-full object-cover"
                />
            )}
        </span>
    )
}
