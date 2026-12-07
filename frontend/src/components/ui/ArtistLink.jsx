import { Link } from 'react-router-dom'
import { artistSubjectPath } from '../../utils/reviewSubject'

// 카드·행 전체를 덮는 링크(after:inset-0) 위에서도 눌리도록 위로 올림. 이름이 없으면 그리지 않음
export default function ArtistLink({ name, itunesArtistId, to, className = '' }) {
    if (!name) return null
    return (
        <Link
            to={to ?? artistSubjectPath(name, itunesArtistId)}
            className={`relative z-10 rounded hover:text-mb-text hover:underline ${className}`}
        >
            {name}
        </Link>
    )
}
