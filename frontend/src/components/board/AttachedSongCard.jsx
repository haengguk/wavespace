import { CoverArt } from '../ui'

// 글쓰기 화면의 첨부한 곡. 회색 면 한 줄(커버 56px · 곡 17px/700 · '아티스트 · 곡'). action은 오른쪽 끝 단추 자리
export default function AttachedSongCard({ title, artist, imageUrl, action, className = '' }) {
    return (
        <div role="group" aria-label="첨부한 곡" className={`mb-tile flex items-center gap-3 p-3 pr-4 ${className}`}>
            <CoverArt src={imageUrl} alt="" size={56} className="!rounded-[8px]" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-lead font-bold leading-snug text-mb-text">{title}</p>
                <p className="mt-0.5 truncate text-sm text-mb-text-2">{[artist, '곡'].filter(Boolean).join(' · ')}</p>
            </div>
            {action && <div className="-mr-1 shrink-0">{action}</div>}
        </div>
    )
}
