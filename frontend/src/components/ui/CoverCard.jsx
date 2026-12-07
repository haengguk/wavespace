import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import ArtistLink from './ArtistLink'
import CoverArt from './CoverArt'

// 링크 안에 링크를 둘 수 없어 카드 전체는 제목 링크를 늘려 덮고, 아티스트 링크만 그 위로 올림
const STRETCHED = "after:absolute after:inset-0 after:rounded after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

// reviewCount가 undefined면 통계 줄을 그리지 않고, 0이면 "리뷰 없음"을 보여 준다.
// artistTo가 있으면 아티스트 이름을 아티스트 화면 링크로. art를 주면 커버 대신 그 이미지(아티스트 원형 사진 등)
export default function CoverCard({ to, state, cover, art, title, artist, artistTo, averageRating, reviewCount, footer }) {
    const titleClass = 'mt-2 line-clamp-2 font-semibold leading-snug text-mb-text'
    return (
        <div className={`min-w-0 ${to ? 'relative' : ''}`}>
            {art ?? <CoverArt src={cover} alt="" className="w-full" />}
            {to ? (
                <Link to={to} state={state} className={`block ${STRETCHED}`}>
                    <span className={titleClass}>{title}</span>
                </Link>
            ) : (
                <p className={titleClass}>{title}</p>
            )}
            {artist && (
                <p className="line-clamp-2 text-sm text-mb-text-2">
                    {artistTo ? <ArtistLink name={artist} to={artistTo} /> : artist}
                </p>
            )}
            {reviewCount !== undefined && (
                <p className="mt-1 flex items-center gap-1 text-sm text-mb-text-2">
                    {reviewCount > 0 ? (
                        <>
                            <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                            <span><b className="font-semibold">{Number(averageRating || 0).toFixed(1)}</b> · 리뷰 <b className="font-semibold">{reviewCount}</b></span>
                        </>
                    ) : '리뷰 없음'}
                </p>
            )}
            {footer}
        </div>
    )
}
