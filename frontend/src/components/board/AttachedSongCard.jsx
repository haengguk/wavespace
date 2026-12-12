import { CoverArt } from '../ui'

// 글쓰기 화면의 첨부한 곡. 테두리·바탕 없이 글 상세의 곡 줄과 같은 크기(커버 60/72px · 곡 17px/700 · '아티스트 · 곡')라
// 쓰는 모습이 올라갈 모습과 같음. action은 오른쪽 끝 단추 자리
export default function AttachedSongCard({ title, artist, imageUrl, action, className = '' }) {
    return (
        <div role="group" aria-label="첨부한 곡" className={`flex items-center gap-3.5 md:gap-4 ${className}`}>
            <CoverArt
                src={imageUrl}
                alt=""
                shadow="shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                className="h-[60px] w-[60px] shrink-0 md:h-[72px] md:w-[72px]"
            />
            <div className="min-w-0 flex-1">
                <p className="truncate text-lead font-bold leading-snug text-mb-text">{title}</p>
                <p className="mt-0.5 truncate text-sm text-mb-text-2">{[artist, '곡'].filter(Boolean).join(' · ')}</p>
            </div>
            {action && <div className="-mr-1.5 shrink-0">{action}</div>}
        </div>
    )
}
