import { ArtistLink, Card } from '../ui'

// 리뷰 탭의 평점 요약 위. 부가 정보라 불러오는 중·실패·겹침 없음이면 아무것도 그리지 않음.
// 평점 요약 카드와 왼쪽 열 폭(260px)을 맞춰 두 카드의 글자 줄이 나란히 정렬
export default function TasteMatchCard({ match, className = '' }) {
    if (!match || match.status === 'NONE') return null

    if (match.status === 'NOT_ENOUGH') {
        return (
            <Card className={className}>
                <p className="text-mb-text-2">
                    같이 평가한 아티스트가 <b className="font-semibold text-mb-text">{match.overlapCount}</b>팀입니다.
                    {' '}{match.minOverlap}팀부터 취향 일치를 보여 드립니다.
                </p>
            </Card>
        )
    }

    const favorites = match.sharedFavorites ?? []
    return (
        <Card className={`flex flex-col gap-4 md:flex-row md:items-center md:gap-10 ${className}`}>
            <div className="md:w-[260px] md:shrink-0">
                <p className="text-stat font-bold text-mb-text">취향 일치 {match.matchPercent}%</p>
                {/* 퍼센트는 근거와 항상 함께. 좁은 열에서 줄이 어색하게 끊기지 않도록 근거 둘을 한 줄씩 */}
                <p className="mt-1 text-mb-text-2">
                    <span className="block">같이 평가한 아티스트 {match.overlapCount}팀</span>
                    <span className="block">별점 차 평균 {Number(match.averageGap).toFixed(1)}점</span>
                </p>
            </div>
            {favorites.length > 0 && (
                <div className="min-w-0">
                    <p className="text-sm text-mb-text-2">둘 다 높게 평가한 아티스트</p>
                    <ul className="mt-1 flex flex-wrap items-baseline font-semibold text-mb-text">
                        {favorites.map((artist, index) => (
                            <li key={artist.itunesArtistId} className="min-w-0">
                                {index > 0 && <span aria-hidden="true" className="px-1.5 font-normal text-mb-text-2">·</span>}
                                <ArtistLink name={artist.name} itunesArtistId={artist.itunesArtistId} />
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Card>
    )
}
