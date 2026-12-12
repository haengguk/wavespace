import { Heart } from 'lucide-react'
import { LikeIcon, RollingNumber } from '../ui'
import { REACTION, REACTION_QUIET } from './reactionClass'

// 기본은 좋아요(하트). 다른 표현이 필요하면 icon·noun으로 교체. quiet는 목록용으로 아이콘과 숫자만
export default function LikeButton({ count, liked, onClick, label, disabled = false, icon = Heart, noun = '좋아요', quiet = false }) {
    return (
        <button
            type="button"
            aria-label={`${label} ${count || 0}`}
            aria-pressed={Boolean(liked)}
            disabled={disabled}
            onClick={onClick}
            className={`${quiet ? REACTION_QUIET : REACTION} disabled:cursor-not-allowed ${liked ? 'font-semibold text-mb-accent-text' : 'text-mb-text-2'}`}
        >
            <LikeIcon icon={icon} liked={liked} className="h-4 w-4" />
            {!quiet && `${noun} `}<RollingNumber value={count || 0} />
        </button>
    )
}
