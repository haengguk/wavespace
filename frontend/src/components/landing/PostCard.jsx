import { useState } from 'react'
import { Heart, MessageCircle } from 'lucide-react'
import Avatar from '../ui/Avatar'
import LandingCover from './LandingCover'
import PreviewButton from './PreviewButton'
import { POST, subjectLine } from './landingData'

// 곡을 붙인 추천 글 한 장. 글쓴이·문구는 예시, 곡과 미리듣기는 실제
export default function PostCard({ track, className = '' }) {
    const [liked, setLiked] = useState(false)
    return (
        <div className={`rounded-2xl border border-[#e8e8ed] bg-white p-4 sm:p-5 ${className}`}>
            <div className="flex items-center gap-2.5">
                <Avatar name={POST.author} size={36} />
                <div className="leading-tight">
                    <p className="text-[15px] font-bold text-mb-text">{POST.author}</p>
                    <p className="text-[14px] text-mb-text-2">{POST.time}</p>
                </div>
            </div>
            <p className="mt-3 break-keep text-[15px] leading-[1.65] text-mb-text">{POST.text}</p>
            {track && (
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-[#f5f5f7] p-2.5 pr-3">
                    <LandingCover src={track.cover} px={100} className="size-12 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold text-mb-text">{track.title}</p>
                        <p className="truncate text-[14px] text-mb-text-2">{subjectLine(track)}</p>
                    </div>
                    <PreviewButton track={track} size={36} />
                </div>
            )}
            <div className="mt-2 flex items-center gap-3 text-[14px] text-mb-text-2">
                <button
                    type="button"
                    aria-pressed={liked}
                    aria-label={liked ? '좋아요 취소' : '좋아요'}
                    onClick={() => setLiked((current) => !current)}
                    data-on={liked || undefined}
                    className="lv-heart -ml-2 inline-flex h-10 items-center gap-1.5 rounded-full px-2 transition-colors hover:text-mb-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                >
                    <Heart aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span className="tabular-nums">{POST.likes + (liked ? 1 : 0)}</span>
                </button>
                <span className="inline-flex items-center gap-1.5">
                    <MessageCircle aria-hidden="true" className="h-[18px] w-[18px]" />
                    <span className="tabular-nums">{POST.comments}</span>
                    <span className="sr-only">개의 댓글</span>
                </span>
            </div>
        </div>
    )
}
