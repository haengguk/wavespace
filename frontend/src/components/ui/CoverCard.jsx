import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import ArtistLink from './ArtistLink'
import CoverArt from './CoverArt'

// 링크 안에 링크를 둘 수 없어 카드 전체는 제목 링크를 늘려 덮고, 아티스트 링크만 그 위로 올림
const STRETCHED = "after:absolute after:inset-0 after:rounded after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

// reviewCount가 1 이상일 때만 별점 통계를 표시. 평가가 없으면 meta(발매 연도·장르 등)로 대체하고 없으면 비움
// artistTo가 있으면 아티스트 이름을 아티스트 화면 링크로. art를 주면 커버 대신 그 이미지(아티스트 원형 사진 등)
// action은 커버 오른쪽 위, play는 오른쪽 아래 모서리에 겹치는 단추(CoverAction, CoverPlay).
// 커버를 감싼 상자는 올리면 움직여 쌓임 순서가 갇히므로 두 단추 모두 그 밖에 둠
// 제목 줄 수가 달라도 별점·정보 줄이 같은 높이에 오도록 카드를 줄 높이만큼 채우고 아래에 붙임
export default function CoverCard({ to, state, cover, art, title, artist, artistTo, averageRating, reviewCount, meta, action, play, footer }) {
    const titleClass = 'mt-2 line-clamp-2 font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]'
    return (
        <div className={`flex h-full min-w-0 flex-col ${to ? 'group relative' : ''}`}>
            <div className={to ? 'mb-cover-lift' : undefined}>
                {art ?? <CoverArt src={cover} alt="" className="w-full" />}
            </div>
            {action && <div className="absolute right-1.5 top-1.5 z-10">{action}</div>}
            {to ? (
                <Link to={to} state={state} className={`block ${STRETCHED}`}>
                    <span className={titleClass}>{title}</span>
                </Link>
            ) : (
                <p className={titleClass}>{title}</p>
            )}
            {artist && (
                // 두 줄 말줄임 줄을 늘리면 셋째 줄이 비치므로, 눌림 영역의 기준을 줄 밖의 상자로 두어 잘리지 않게 함
                <div className={artistTo ? 'relative z-10 w-fit max-w-full' : undefined}>
                    <p className="line-clamp-2 text-sm text-mb-text-2">
                        {artistTo
                            ? <ArtistLink name={artist} to={artistTo} className="before:absolute before:-inset-x-1 before:-bottom-[11px] before:-top-[3px] before:content-['']" />
                            : artist}
                    </p>
                </div>
            )}
            <div className="mt-auto">
                {reviewCount > 0 ? (
                    <p className="mt-1 flex items-center gap-1 text-sm text-mb-text-2">
                        <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                        <span><b className="font-semibold">{Number(averageRating || 0).toFixed(1)}</b> · 리뷰 <b className="font-semibold">{reviewCount}</b></span>
                    </p>
                ) : meta ? (
                    <p className="mt-1 truncate text-sm text-mb-text-2">{meta}</p>
                ) : null}
                {footer}
            </div>
            {play && (
                <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-square items-end justify-end p-2">
                    <div className="pointer-events-auto flex">{play}</div>
                </div>
            )}
        </div>
    )
}
