import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { artistSubjectPath } from '../../utils/reviewSubject'
import {
    ArtistPhotoCredit, Card, ErrorNotice, InfoGrid, ListenLinks, PreviewCredit, RatingHistogram, Skeleton,
} from '../ui'

const MEMBER_PREVIEW = 6
const INLINE_LINK = 'rounded text-mb-text hover:underline'
// 쉼표로 이어져 여러 줄이 되는 링크. 줄마다 28px을 통째로 눌림 영역으로 쓰되 위아래 줄과 겹치지 않고, 좌우는 쉼표 절반까지만
const LIST_LINK = `${INLINE_LINK} -mx-[3px] inline-block max-w-full px-[3px] leading-7`

// 'YYYY-MM-DD'를 시간대 변환 없이 정밀도까지만 표기
function formatBeginDate(value, precision) {
    if (!value) return null
    const [year, month, day] = value.split('-').map(Number)
    if (precision === 'DAY') return `${year}년 ${month}월 ${day}일`
    if (precision === 'MONTH') return `${year}년 ${month}월`
    return `${year}년`
}

const hostOf = (url) => {
    try {
        return new URL(url).hostname.replace(/^www\./, '')
    } catch {
        return null
    }
}

function ExternalLink({ href, children }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={`mb-ext mb-hit inline-flex items-center gap-0.5 ${INLINE_LINK}`}>
            {children}
            <ArrowUpRight className="mb-ext-arrow h-3.5 w-3.5 shrink-0 text-mb-text-2" aria-hidden="true" />
            <span className="sr-only">(새 창)</span>
        </a>
    )
}

// 멤버·소속 그룹. Apple Music ID를 아는 대상만 아티스트 화면으로 연결하고 나머지는 글자만
function ArtistNames({ artists, total = artists.length, max = artists.length }) {
    const shown = artists.slice(0, max)
    const rest = total - shown.length
    return (
        <>
            {shown.map((artist, index) => (
                <Fragment key={`${artist.name}-${index}`}>
                    {index > 0 && ', '}
                    {artist.itunesArtistId
                        ? <Link to={artistSubjectPath(artist.name, artist.itunesArtistId)} className={LIST_LINK}>{artist.name}</Link>
                        : artist.name}
                </Fragment>
            ))}
            {rest > 0 && ` 외 ${rest}명`}
        </>
    )
}

function socialLinks(info) {
    return [
        info.instagram && { label: 'Instagram', href: `https://www.instagram.com/${info.instagram}/` },
        info.youtubeChannelId && { label: 'YouTube', href: `https://www.youtube.com/channel/${info.youtubeChannelId}` },
        info.x && { label: 'X', href: `https://x.com/${info.x}` },
    ].filter(Boolean)
}

// 위키데이터 값과 iTunes 값을 출생·결성 → 출신 → 멤버·소속 그룹 → 레이블 → 장르 → 첫 발매 → 앨범 → 웹사이트 → SNS → 출처 순으로
function artistInfoItems(info, itunes) {
    const person = info?.kind === 'PERSON'
    const website = info?.website ? hostOf(info.website) : null
    const social = info ? socialLinks(info) : []
    const members = info?.members ?? []
    const memberOf = info?.memberOf ?? []
    return [
        { label: person ? '출생' : '결성', value: formatBeginDate(info?.beginDate, info?.beginPrecision) },
        { label: '출신', value: info?.origin },
        members.length > 0
            ? { label: '멤버', value: <ArtistNames artists={members} total={info.memberTotal ?? members.length} max={MEMBER_PREVIEW} /> }
            : { label: '소속 그룹', value: memberOf.length > 0 ? <ArtistNames artists={memberOf} /> : null },
        { label: '레이블', value: info?.labels?.length > 0 ? info.labels.join(', ') : null },
        ...itunes,
        { label: '웹사이트', value: website ? <ExternalLink href={info.website}>{website}</ExternalLink> : null },
        {
            label: 'SNS',
            value: social.length > 0 ? social.map((link, index) => (
                <Fragment key={link.label}>
                    {index > 0 && ' · '}
                    <ExternalLink href={link.href}>{link.label}</ExternalLink>
                </Fragment>
            )) : null,
        },
        {
            label: '출처',
            value: info?.wikidataId ? (
                <>iTunes · <ExternalLink href={`https://www.wikidata.org/wiki/${info.wikidataId}`}>Wikidata</ExternalLink></>
            ) : 'iTunes',
        },
    ]
}

// 아티스트 사이드의 정보 카드: 별점 분포 → 정보 행 → 듣는 곳과 출처.
// info: 프로필의 위키데이터 정보(없으면 iTunes 행만), itunesItems: 장르·첫 발매·앨범 행,
// unavailable: iTunes 아티스트 ID를 확인하지 못해 분포를 그릴 수 없는 상태,
// selectedRating·onSelectRating: 리뷰 탭의 별점 필터. 글 리뷰가 없으면 onSelectRating 없이 수치만
export default function ArtistInfoCard({ summary, ratingsFailed, unavailable, selectedRating, onSelectRating, info, itunesItems, artistName, artistId, preview, media }) {
    return (
        <section aria-labelledby="artist-info-heading">
            <Card>
                <h2 id="artist-info-heading" className="mb-3 text-lead font-semibold text-mb-text">정보</h2>
                {summary ? (
                    <RatingHistogram compact distribution={summary.distribution} selectedRating={selectedRating} onSelectRating={onSelectRating} />
                ) : ratingsFailed ? (
                    <ErrorNotice>별점 분포를 불러오지 못했습니다.</ErrorNotice>
                ) : !unavailable && (
                    <Skeleton height={100} />
                )}
                <InfoGrid items={artistInfoItems(info, itunesItems)} single className={unavailable ? 'text-sm' : 'mt-3 text-sm'} />
                {/* 듣는 곳과 출처는 카드 맨 아래 한 묶음. 정보 행마다 아래 선이 있어 마지막 행의 선이 구분선 */}
                <div className="mt-2 flex flex-col items-start gap-1">
                    <ListenLinks appleMusicUrl={artistId ? `https://music.apple.com/kr/artist/${artistId}` : null} artist={artistName} />
                    {preview && <PreviewCredit />}
                    <ArtistPhotoCredit image={media.photo} banner={media.banner} />
                </div>
            </Card>
        </section>
    )
}
