import { Music } from 'lucide-react'
import { CoverArt } from '../ui'

const SIZED_ARTWORK = /\/\d+x\d+bb\.(jpg|png|webp)$/

// 목록 행마다 큰 blur 필터를 그리지 않도록 8px 썸네일을 늘려 번진 색만 사용. 크기를 바꿀 수 없는 주소만 필터로 흐림
function washOf(imageUrl) {
    if (SIZED_ARTWORK.test(imageUrl)) return { src: imageUrl.replace(SIZED_ARTWORK, '/8x8bb.$1'), filter: '' }
    return { src: imageUrl, filter: 'blur-2xl' }
}

// 글에 첨부한 곡 카드. 목록 행과 글쓰기 화면이 같은 모양을 쓰도록 공유. action은 오른쪽 끝 단추 자리
export default function AttachedSongCard({ title, artist, imageUrl, action, className = '' }) {
    const wash = imageUrl ? washOf(imageUrl) : null
    return (
        <div className={`mb-tint relative flex max-w-md items-center gap-3 overflow-hidden rounded-lg border border-mb-border bg-mb-surface-2 p-2 ${action ? 'pr-1' : 'pr-4'} ${className}`}>
            {wash && (
                // 위 글자가 모두 잉크·반투명 잉크라 검은 커버에서도 4.5:1이 남는 번짐 세기(상한 25%)
                <img
                    src={wash.src}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    className={`pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover opacity-15 saturate-150 ${wash.filter}`}
                />
            )}
            <CoverArt src={imageUrl} alt="" size={56} className="relative" />
            <div className="relative min-w-0 flex-1">
                <p className="inline-flex items-center gap-1 text-sm font-semibold text-mb-text-2">
                    <Music className="h-3.5 w-3.5 text-mb-accent-text" aria-hidden="true" />
                    첨부한 곡
                </p>
                <p className="truncate text-sm font-semibold text-mb-text">{title}</p>
                {artist && <p className="truncate text-sm text-mb-text-2">{artist}</p>}
            </div>
            {action && <div className="relative shrink-0">{action}</div>}
        </div>
    )
}
