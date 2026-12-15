import { Link } from 'react-router-dom'
import useCountUp from '../../hooks/useCountUp'
import useInView from '../../hooks/useInView'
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

// 랜딩의 취향 일치와 같은 움직임. 화면에 들어오면 숫자와 막대가 0에서 한 번 오름.
// 좁은 화면은 최근 활동 아래라 보이기 전에 끝나지 않게 화면 진입부터 셈. 낭독기는 오르는 중간값 없이 끝값만 읽음
function MatchPercent({ value, overlapCount }) {
    const [ref, inView] = useInView({ threshold: 0.6 })
    const percent = useCountUp(value, inView, { duration: 900, delay: 150 })

    return (
        <div ref={ref}>
            {/* 퍼센트는 근거와 항상 함께. 휴대폰은 한 줄, 옆 칸(lg)에서는 위아래 */}
            <div className="flex items-center gap-x-5 gap-y-2 lg:flex-col lg:items-start">
                <p className="text-display font-bold leading-none tracking-[-0.03em] text-mb-text tabular-nums">
                    <span className="sr-only">{value}%</span>
                    <span aria-hidden="true" className="relative inline-block">
                        {/* 끝값 폭을 미리 잡아 자릿수가 늘 때 옆 글자가 밀리지 않게 */}
                        <span className="invisible">{value}%</span>
                        <span data-count className="absolute left-0 top-0">{percent}%</span>
                    </span>
                </p>
                <p className="text-sm text-mb-text-2">같이 평가한 아티스트 {overlapCount}팀</p>
            </div>
            <div aria-hidden="true" className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--mb-viz-track)]">
                <div data-bar className="h-full rounded-full bg-mb-text" style={{ width: `${percent}%` }} />
            </div>
        </div>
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
            <MatchPercent value={match.matchPercent} overlapCount={match.overlapCount} />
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
