import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCursorList } from '../../hooks/useCursorList'
import useMediaQuery, { BELOW_SM } from '../../hooks/useMediaQuery'
import { formatRating, roundToHalf } from '../../utils/rating'
import { groupCountText, groupRatingsUrl } from '../../utils/ratingGroup'
import { previewTargetOf } from '../../utils/reviewPreview'
import { reviewSubject } from '../../utils/reviewSubject'
import SongPreviewButton from '../artist/SongPreviewButton'
import useSongPreview from '../artist/useSongPreview'
import useRatePreviews from '../onboarding/useRatePreviews'
import PreviewButton from '../review/PreviewButton'
import { Button, ErrorNotice, RatingLine, Skeleton, SubjectArt, SubjectSubline } from '../ui'
import FeedItem from './FeedItem'
import FoldTile, { FoldTileFooter } from './FoldTile'

const PAGE_SIZE = 20
const NO_SONGS = []
const ROW_LINK = "block truncate rounded text-body font-semibold leading-snug text-mb-text after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

// 곡은 목록 순서대로 이어 듣고(preview는 useSongPreview 결과), 앨범은 첫 수록곡, 아티스트는 대표곡 하나
function RatedPlay({ review, subject, preview, eager, ...buttonProps }) {
    if (subject.kind === 'SONG') return preview && <SongPreviewButton song={subject} preview={preview} {...buttonProps} />
    const target = previewTargetOf(review)
    return target && <PreviewButton target={target} title={subject.title} eager={eager} {...buttonProps} />
}

// 제목은 곡·앨범·아티스트 화면, 별점은 리뷰 상세로. 묶이지 않은 평가 줄과 같은 규칙.
// 재생 단추는 오른쪽 끝, 좁은 화면은 제목이 더 잘리지 않도록 커버 위
function RatedRow({ review, preview, eager }) {
    const narrow = useMediaQuery(BELOW_SM)
    const subject = reviewSubject(review)
    const play = { review, subject, preview, eager }
    return (
        <li className="group relative flex min-h-[60px] items-center gap-3">
            <span className="relative h-11 w-11 shrink-0">
                <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover} photo={subject.photo} size={44} />
                {narrow && <RatedPlay {...play} variant="cover" className={subject.imageShape === 'round' ? '!rounded-full' : ''} />}
            </span>
            <div className="min-w-0 flex-1">
                {subject.to
                    ? <Link to={subject.to} className={ROW_LINK}>{subject.title}</Link>
                    : <p className="truncate text-body font-semibold leading-snug text-mb-text">{subject.title}</p>}
                <SubjectSubline subject={subject} className="truncate text-sm text-mb-text-2" />
            </div>
            <Link
                to={`/reviews/${review.id}`}
                aria-label={`리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점`}
                className="mb-hit z-10 inline-flex shrink-0 rounded"
            >
                <RatingLine value={review.rating} size="sm" />
            </Link>
            {/* 들을 수 없는 줄도 자리를 남겨 별점의 세로선을 맞춤 */}
            {!narrow && (
                <span className="z-10 flex h-9 w-9 shrink-0">
                    <RatedPlay {...play} className="[&[aria-disabled=true]:not(:focus)]:invisible" />
                </span>
            )}
        </li>
    )
}

const SkeletonRow = () => (
    <li aria-hidden="true" className="flex min-h-[60px] items-center gap-3">
        <Skeleton containerClassName="h-11 w-11 shrink-0 leading-none" height="100%" borderRadius={6} />
        <div className="min-w-0 flex-1">
            <Skeleton width="45%" height={16} />
            <Skeleton width="30%" height={14} />
        </div>
    </li>
)

// 곡마다 따로 물으면 iTunes 호출 제한에 걸리므로 미리듣기 주소는 묶어서 조회.
// waiting이면 곧 전체 목록이 오므로 조회를 미뤄 두 번 묻지 않음.
// 앨범·아티스트는 하나씩 물어야 해서 터치 기기의 미리 조회는 첫 쪽까지만
function RatedRows({ items, waiting = false }) {
    const songs = useMemo(() => items.filter(({ review }) => reviewSubject(review).kind === 'SONG' && review.song?.itunesTrackId)
        .map(({ review: { song } }) => ({ ...song, trackId: song.itunesTrackId })), [items])
    const previewUrls = useRatePreviews(waiting ? NO_SONGS : songs)
    const tracks = useMemo(() => songs.map((song) => ({ ...song, previewUrl: previewUrls[song.trackId] })), [songs, previewUrls])
    const previewOf = useSongPreview(tracks)
    const previews = new Map(tracks.map((track) => [track.trackId, previewOf(track)]))
    return items.map(({ activityId, review }, index) => (
        <RatedRow key={activityId} review={review} preview={previews.get(review.song?.itunesTrackId)} eager={index < PAGE_SIZE} />
    ))
}

// 묶음과 이어 받는 목록에는 위에 줄로 보인 평가도 들어 있어 뺌
const useOthers = (items, shownId) => useMemo(() => items.filter((item) => item.activityId !== shownId), [items, shownId])

// 이미 받은 최근 평가를 먼저 보이고 나머지 자리는 뼈대로 잡아, 이어 받는 동안 아래 줄이 밀리지 않음
// version은 새로 평가하거나 지울 때 달라지는 값. 처음과 다르면 지금 목록을 둔 채 첫 쪽부터 다시 받음
function RemainingRatings({ url, group, shownId }) {
    const version = `${shownId} ${group.count}`
    const [firstVersion] = useState(version)
    const list = useCursorList(url, PAGE_SIZE, { refreshKey: version === firstVersion ? 0 : version })
    const waiting = Math.min(group.count, PAGE_SIZE) - group.items.length
    const items = useOthers(list.state === 'ready' ? list.items : group.items, shownId)
    return (
        <>
            <ul aria-busy={list.state === 'loading'}>
                <RatedRows items={items} waiting={list.state === 'loading'} />
                {list.state === 'loading' && Array.from({ length: waiting }, (_, index) => <SkeletonRow key={index} />)}
            </ul>
            {list.state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>나머지 평가를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
                </div>
            )}
            {list.moreError && <ErrorNotice className="mt-2">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>}
            <FoldTileFooter list={list} moreLabel="평가 더 보기" />
        </>
    )
}

// 한 사람이 하루에 별점만 준 평가 여럿. 가장 최근 하나는 다른 평가와 같은 줄로 보이고, 나머지는 그 아래 타일로 접음
export default function RatingGroup({ item, now }) {
    const { actor, activityId, ratingGroup: group } = item
    const url = groupRatingsUrl(actor.id, group.date)
    const items = useOthers(group.items, activityId)
    const [countText] = groupCountText({ ...group, count: group.count - 1 })
    return (
        <>
            <div key={activityId} data-feed-row=""><FeedItem item={item} now={now} /></div>
            <FoldTile actor={actor} reviews={items.map(({ review }) => review)} phrase="님이 평가한 다른" count={countText} stateKey={url}>
                {group.count > group.items.length
                    ? <RemainingRatings url={url} group={group} shownId={activityId} />
                    : <><ul><RatedRows items={items} /></ul><FoldTileFooter /></>}
            </FoldTile>
        </>
    )
}
