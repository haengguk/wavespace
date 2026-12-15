import { Link } from 'react-router-dom'
import { ArrowUpRight, Star } from 'lucide-react'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { formatAverage } from '../../utils/rating'
import { Card, Skeleton, SubjectArt } from '../ui'

const LISTENBRAINZ_HOME = 'https://listenbrainz.org'
const SKELETON_ROWS = 3

function SimilarRow({ artist }) {
    return (
        <li>
            <Link
                to={artistSubjectPath(artist.name, artist.itunesArtistId)}
                className="mb-press flex items-center gap-3 px-3 py-2.5 hover:bg-mb-surface-2"
            >
                <SubjectArt shape="round" name={artist.name} photo={artist.image} size={48} className="shrink-0" />
                <span className="min-w-0">
                    <span className="block truncate text-title font-semibold text-mb-text">{artist.name}</span>
                    {artist.reviewCount > 0 && (
                        <span className="flex items-center gap-1 text-sm text-mb-text-2">
                            <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                            <span className="sr-only">평균</span>
                            <span>{formatAverage(artist.averageRating)} · 평가 {artist.reviewCount}</span>
                        </span>
                    )}
                </span>
            </Link>
        </li>
    )
}

// ListenBrainz 추천 가운데 우리 아티스트로 연결된 것만. 결과가 없으면 구역째 숨김
export default function SimilarArtists({ similar, idBase, className = '' }) {
    if (similar.state === 'hidden') return null
    const headingId = `${idBase}-heading`
    const loading = similar.state === 'loading'

    return (
        <section aria-labelledby={headingId} aria-busy={loading || undefined} className={className}>
            <h2 id={headingId} className="mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">비슷한 아티스트</h2>
            {loading ? (
                <Card padded={false} className="divide-y divide-mb-border overflow-hidden" aria-hidden="true">
                    {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                        <div key={index} className="flex items-center gap-3 px-3 py-2.5">
                            <Skeleton circle width={48} height={48} />
                            <Skeleton width={120} />
                        </div>
                    ))}
                </Card>
            ) : (
                <div className="mb-fade-in">
                    <Card padded={false} className="overflow-hidden">
                        <ul className="divide-y divide-mb-border">
                            {similar.items.map((artist) => <SimilarRow key={artist.itunesArtistId} artist={artist} />)}
                        </ul>
                    </Card>
                    <p className="mt-2 text-sm text-mb-text-2">
                        추천 데이터:{' '}
                        <a
                            href={LISTENBRAINZ_HOME}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mb-ext mb-hit inline-flex items-center gap-0.5 underline hover:text-mb-text"
                        >
                            ListenBrainz
                            <ArrowUpRight className="mb-ext-arrow h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="sr-only">(새 창)</span>
                        </a>
                    </p>
                </div>
            )}
        </section>
    )
}
