import { Heart } from 'lucide-react'
import { LikeIcon, RollingNumber } from '../ui'
import { REACTION, REACTION_PILL, REACTION_PILL_IDLE, REACTION_QUIET } from './reactionClass'

const toneClass = ({ pill, quiet, liked }) => {
    if (pill) return `${REACTION_PILL} ${liked ? 'bg-mb-accent text-mb-accent-ink' : REACTION_PILL_IDLE}`
    return `${quiet ? REACTION_QUIET : REACTION} ${liked ? 'font-semibold text-mb-accent-text' : 'text-mb-text-2'}`
}

// 기본은 좋아요(하트). 다른 표현이 필요하면 icon·noun으로 교체. quiet는 목록용으로 아이콘과 숫자만, pill은 채운 알약.
// hideCount는 바로 위 집계 줄에 숫자가 있을 때 글자만(이름에는 숫자 유지)
export default function LikeButton({ count, liked, onClick, label, disabled = false, icon = Heart, noun = '좋아요', quiet = false, pill = false, hideCount = false }) {
    return (
        <button
            type="button"
            aria-label={`${label} ${count || 0}`}
            aria-pressed={Boolean(liked)}
            disabled={disabled}
            onClick={onClick}
            className={`disabled:cursor-not-allowed ${toneClass({ pill, quiet, liked })}`}
        >
            <LikeIcon icon={icon} liked={liked} className="h-4 w-4" />
            {!quiet && noun}{!quiet && !hideCount && ' '}{!hideCount && <RollingNumber value={count || 0} />}
        </button>
    )
}
