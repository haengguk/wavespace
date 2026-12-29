import { Heart } from 'lucide-react'
import { LikeIcon, RollingNumber } from '../ui'
import { REACTION, REACTION_ICON, REACTION_QUIET } from './reactionClass'

// 기본은 좋아요(하트). 다른 표현이 필요하면 icon·noun으로 교체. quiet는 목록용으로 아이콘과 숫자만.
// small은 댓글마다 붙는 좋아요처럼 본문보다 물러나야 하는 자리의 작은 회색 아이콘.
// hideCount는 바로 위 집계 줄에 숫자가 있을 때 글자만(이름에는 숫자 유지)
export default function LikeButton({ count, liked, onClick, label, disabled = false, icon = Heart, noun = '좋아요', quiet = false, small = false, hideCount = false }) {
    const tone = small ? 'text-mb-text-2 hover:text-mb-text' : 'text-mb-text'
    return (
        <button
            type="button"
            aria-label={`${label} ${count || 0}`}
            aria-pressed={Boolean(liked)}
            disabled={disabled}
            onClick={onClick}
            className={`disabled:cursor-not-allowed ${quiet ? REACTION_QUIET : REACTION} ${liked ? 'font-semibold text-mb-like' : tone}`}
        >
            <LikeIcon icon={icon} liked={liked} className={small ? 'h-4 w-4' : REACTION_ICON} />
            {!quiet && noun}{!quiet && !hideCount && ' '}{!hideCount && <RollingNumber value={count || 0} />}
        </button>
    )
}
