import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { Button, SubjectArt } from '../ui'
import { formatAverage } from '../../utils/rating'
import { SUBJECT_KIND_LABEL, reviewTargetPath } from '../../utils/reviewSubject'

// 리뷰가 가리키는 곡·앨범·아티스트의 요약. target은 ReviewDetailResponseDto.target
export default function ReviewTargetCard({ target, className = '' }) {
    const isArtist = target.type === 'ARTIST'
    const kind = SUBJECT_KIND_LABEL[target.type] ?? '곡'
    const to = reviewTargetPath(target)
    const cover = target.imageUrl?.replace('100x100', '300x300')

    return (
        <section aria-label={`리뷰한 ${kind}`} className={`rounded-lg border border-mb-border/80 bg-mb-surface p-4 ${className}`}>
            <div className="flex gap-4">
                <Link to={to} tabIndex={-1} aria-hidden="true" className={`shrink-0 ${isArtist ? 'rounded-full' : 'rounded'}`}>
                    <SubjectArt shape={isArtist ? 'round' : 'square'} name={target.title} src={cover} photo={target.artistImage} className="w-24 sm:w-32" />
                </Link>
                <div className="min-w-0 self-center">
                    <p className="text-lg font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">
                        <Link to={to} className="rounded hover:underline">{target.title}</Link>
                    </p>
                    {!isArtist && target.artist && (
                        <p className="-my-1 text-body text-mb-text-2 [overflow-wrap:anywhere]">
                            <Link to={`/artists/${encodeURIComponent(target.artist)}`} className="inline-flex min-h-11 items-center rounded hover:underline">{target.artist}</Link>
                        </p>
                    )}
                    <p className="mt-1 text-sm text-mb-text-2">
                        {kind}{target.releaseYear ? ` · ${target.releaseYear}` : ''}
                    </p>
                </div>
            </div>

            <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-sm text-mb-text-2">
                커뮤니티 평균
                {target.reviewCount > 0 ? (
                    <>
                        <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                        <span><b className="font-semibold text-mb-text">{formatAverage(target.averageRating)}</b> / 5 · 평가 <b className="font-semibold text-mb-text">{target.reviewCount}</b></span>
                    </>
                ) : (
                    <span>없음</span>
                )}
            </p>

            <Button variant="secondary" className="mt-3 w-full" to={to}>{kind} 보기</Button>
        </section>
    )
}
