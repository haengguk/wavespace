import { Link } from 'react-router-dom'
import { artistSubjectPath } from '../../utils/reviewSubject'

// 카드·행 전체를 덮는 링크(after:inset-0) 위에서도 눌리도록 위로 올림. 이름이 없으면 그리지 않음.
// 말줄임 줄(truncate) 안에 둘 때는 줄에 mb-hit-line을 붙여야 아래로 넓힌 눌림 영역이 잘리지 않음
export default function ArtistLink({ name, itunesArtistId, to, className = 'mb-hit-under z-10' }) {
    if (!name) return null
    return (
        <Link
            to={to ?? artistSubjectPath(name, itunesArtistId)}
            className={`rounded hover:text-mb-text hover:underline ${className}`}
        >
            {name}
        </Link>
    )
}
