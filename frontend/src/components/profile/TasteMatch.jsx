import { Link } from 'react-router-dom'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { SectionHeader, SubjectArt } from '../ui'

// 사진 위에 얇은 고리를 겹쳐 흰 배경 사진이 바탕에 묻히지 않게. 사진이 없으면 이름 첫 글자
function SharedArtist({ artist }) {
    return (
        <li className="min-w-0">
            <Link
                to={artistSubjectPath(artist.name, artist.itunesArtistId)}
                className="group relative flex items-center gap-2.5 rounded-lg before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']"
            >
                <span className="relative h-8 w-8 shrink-0 rounded-full">
                    <SubjectArt shape="round" name={artist.name} photo={artist.image} size={32} className="!ring-0" />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/[0.08]" />
                </span>
                <span className="truncate text-sm font-semibold text-mb-text group-hover:underline">{artist.name}</span>
            </Link>
        </li>
    )
}

// 남의 프로필에서 나와의 취향 일치. 부가 정보라 불러오는 중·실패·겹침 없음이면 아무것도 그리지 않음
export default function TasteMatch({ match }) {
    if (!match || match.status === 'NONE') return null

    if (match.status === 'NOT_ENOUGH') {
        return (
            <section aria-label="취향 일치">
                <SectionHeader title="취향 일치" className="!mb-3" />
                <p className="text-mb-text-2">
                    같이 평가한 아티스트가 <b className="font-semibold text-mb-text">{match.overlapCount}</b>팀입니다.
                    {' '}{match.minOverlap}팀부터 취향 일치를 보여 드립니다.
                </p>
            </section>
        )
    }

    const favorites = match.sharedFavorites ?? []
    return (
        <section aria-label="취향 일치">
            <SectionHeader title="취향 일치" className="!mb-3" />
            {/* 퍼센트는 근거와 항상 함께. 휴대폰은 한 줄, 옆 칸(lg)에서는 위아래 */}
            <div className="flex items-center gap-x-5 gap-y-2 lg:flex-col lg:items-start">
                <p className="text-display font-bold leading-none tracking-[-0.03em] text-mb-text">{match.matchPercent}%</p>
                <p className="text-sm text-mb-text-2">같이 평가한 아티스트 {match.overlapCount}팀</p>
            </div>
            {favorites.length > 0 && (
                <>
                    <h3 className="mt-5 text-sm text-mb-text-2">둘 다 높게 평가한 아티스트</h3>
                    <ul className="mt-2.5 flex flex-col gap-2">
                        {favorites.map((artist) => <SharedArtist key={artist.itunesArtistId} artist={artist} />)}
                    </ul>
                </>
            )}
        </section>
    )
}
