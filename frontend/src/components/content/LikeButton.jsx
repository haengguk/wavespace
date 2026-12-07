import { Heart } from 'lucide-react'
import { LikeIcon, RollingNumber } from '../ui'

// 기본은 좋아요(하트). 다른 표현이 필요하면 icon·noun으로 교체
export default function LikeButton({ count, liked, onClick, label, disabled = false, icon = Heart, noun = '좋아요' }) {
    return (
        <button
            type="button"
            aria-label={`${label} ${count || 0}`}
            aria-pressed={Boolean(liked)}
            disabled={disabled}
            onClick={onClick}
            className={`mb-press relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 disabled:cursor-not-allowed ${liked ? 'font-semibold text-mb-accent-text' : 'text-mb-text-2'}`}
        >
            <LikeIcon icon={icon} liked={liked} className="h-4 w-4" />
            {noun} <RollingNumber value={count || 0} />
        </button>
    )
}
