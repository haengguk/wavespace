import { useEffect, useState } from 'react'
import { Play, Star } from 'lucide-react'
import api from '../../api/axios'
import { Button, RatingStars } from '../ui'
import { logError } from '../../utils/logError'
import { fetchGenres, genreGradient } from './genreMood'
import { StepFrame } from './OnboardingLayout'

const MAX_MINE = 5
// 커버 부채에서 가운데부터 좌우로 번갈아 채우는 칸
const ARC_SLOTS = [0, -1, 1, -2, 2]
// 쇼케이스 그림은 실제 글·평가를 긁어오지 않는 정해진 예시. 표지만 공개 인기 곡에서 빌림
// 0.5점부터 5점까지 열 칸. 평균 약 4.3, 0표 칸(0.5·1·2점)은 회색 바닥선으로 보임
const SAMPLE_DISTRIBUTION = [0, 0, 1, 0, 2, 3, 9, 14, 24, 22]
const SAMPLE_REVIEW = '후렴에서 터지는 기타가 하루 종일 맴돌아요.'
const SAMPLE_POST = { title: '비 오는 날 틀어 두기 좋은 곡', body: '창문 열어 두고 들으면 하루가 조금 조용해져요.' }
const SAMPLE_LIST = { title: '출근길에 듣는 브릿팝', count: 12 }

const big = (url) => url?.replace('100x100', '300x300')

// 첫 평가 단계(StepRate)의 'N곡 평가함'과 같은 기준: 별점이 있는 곡 평가를 곡마다 한 번
const ratedSongs = (reviews) => [...new Map(
    reviews.filter((review) => review.songItunesTrackId).map((review) => [review.songItunesTrackId, review]),
).values()].filter((review) => review.rating > 0)

// 그림 칸(장식, 읽지 않음) 아래에 기능 이름·설명과 이동 단추. 이동하면 온보딩을 마치고 그 화면으로
function BentoCard({ title, description, linkLabel, to, onLeave, tint, className = '', children }) {
    return (
        <li className={`flex flex-col overflow-hidden rounded-[20px] bg-mb-surface shadow-[0_18px_44px_-28px_rgba(17,17,17,0.35)] ring-1 ring-black/[0.06] ${className}`}>
            <div aria-hidden="true" className="relative flex-1 overflow-hidden p-5 pb-4" style={{ backgroundImage: tint }}>
                {children}
            </div>
            <div className="flex items-end justify-between gap-3 border-t border-black/[0.05] p-5">
                <div className="min-w-0">
                    <h2 className="text-lead font-semibold text-mb-text">{title}</h2>
                    <p className="mt-1 text-balance break-keep text-sm leading-relaxed text-mb-text-2">{description}</p>
                </div>
                <Button
                    variant="secondary"
                    size="sm"
                    className="shrink-0 px-4"
                    to={to}
                    onClick={(event) => {
                        event.preventDefault()
                        onLeave(to)
                    }}
                >
                    {linkLabel}
                </Button>
            </div>
        </li>
    )
}

// 곡 상세·프로필 RatingHistogram과 같은 세로 막대·회색 바닥선·축 이름. 그림이라 툴팁·초점은 없음
function SampleHistogram() {
    const max = Math.max(...SAMPLE_DISTRIBUTION)
    return (
        <div className="mt-4">
            <div className="flex h-14 items-end gap-1">
                {SAMPLE_DISTRIBUTION.map((count, index) => (
                    <span
                        key={index}
                        className={`flex-1 ${count === 0 ? 'h-[3px] rounded-sm bg-mb-border' : 'rounded-t bg-mb-star'}`}
                        style={count === 0 ? undefined : { height: `${Math.max((count / max) * 100, 6)}%` }}
                    />
                ))}
            </div>
            <div className="mt-1 flex justify-between text-sm text-mb-text-2">
                <span className="inline-flex items-center gap-0.5">0.5<Star className="h-3 w-3 fill-current" /></span>
                <span className="inline-flex items-center gap-0.5">5<Star className="h-3 w-3 fill-current" /></span>
            </div>
        </div>
    )
}

// 디깅: 커버 부채(모양은 index.css .mb-cover-arc)와 가운데 곡을 30초 듣는 모습. 휴대폰은 위아래, 768px부터 가로
function DigShowcase({ songs }) {
    const current = songs[0]
    if (!current) return null
    return (
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
            <div className="mb-cover-arc w-full md:w-[54%]">
                {ARC_SLOTS.slice(0, songs.length).map((slot, index) => (
                    <img
                        key={slot}
                        src={big(songs[index].imageUrl)}
                        alt=""
                        decoding="async"
                        style={{ '--i': slot, '--d': Math.abs(slot), zIndex: 10 - Math.abs(slot) }}
                        className="rounded-xl bg-mb-surface-2 object-cover shadow-md outline outline-1 outline-offset-[-1px] outline-black/[0.08]"
                    />
                ))}
            </div>
            <div className="min-w-0 flex-1 rounded-xl bg-mb-surface p-3.5 shadow-[0_6px_18px_-10px_rgba(17,17,17,0.25)] ring-1 ring-black/[0.05]">
                <p className="truncate text-title font-semibold text-mb-text">{current.title}</p>
                <p className="truncate text-sm text-mb-text-2">{current.artist}</p>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-mb-surface-3">
                    <div className="h-full w-[40%] rounded-full bg-mb-text" />
                </div>
                <div className="mt-1.5 flex justify-between text-sm tabular-nums text-mb-text-2">
                    <span>0:12</span>
                    <span>0:30</span>
                </div>
            </div>
        </div>
    )
}

// 넓은 칸(768px 이상 두 열 폭)에서는 표지·점수·분포 | 한 줄 평을 가로로
function ReviewShowcase({ cover }) {
    return (
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-4">
                {cover && <img src={big(cover)} alt="" className="h-24 w-24 shrink-0 -rotate-3 rounded-xl object-cover shadow-lg md:h-28 md:w-28" />}
                <div className="min-w-0 flex-1">
                    <p className="text-display-sm font-bold leading-none tabular-nums text-mb-text">4.3</p>
                    <RatingStars value={4.3} size="sm" className="mt-1.5" />
                    <SampleHistogram />
                </div>
            </div>
            <div className="md:w-[46%]">
                <div className="rounded-xl bg-mb-surface p-3.5 shadow-[0_6px_18px_-10px_rgba(17,17,17,0.25)] ring-1 ring-black/[0.05]">
                    <RatingStars value={4.5} size="compact" />
                    <p className="mt-1.5 text-body font-semibold leading-snug text-mb-text">{SAMPLE_REVIEW}</p>
                </div>
            </div>
        </div>
    )
}

function PostShowcase({ song }) {
    return (
        <div className="rounded-xl bg-mb-surface p-3.5 shadow-[0_6px_18px_-10px_rgba(17,17,17,0.25)] ring-1 ring-black/[0.05]">
            <p className="text-title font-semibold text-mb-text">{SAMPLE_POST.title}</p>
            <p className="mt-1 text-sm text-mb-text-2">{SAMPLE_POST.body}</p>
            {song && (
                <div className="mt-3 flex items-center gap-3 rounded-lg bg-mb-surface-2 p-2 pr-2.5">
                    <img src={big(song.imageUrl)} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-mb-text">{song.title}</p>
                        <p className="truncate text-sm text-mb-text-2">{song.artist} · 곡</p>
                    </div>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mb-text text-white">
                        <Play className="h-3.5 w-3.5 translate-x-px fill-current" />
                    </span>
                </div>
            )}
        </div>
    )
}

// 리스트 표지 다섯 장을 카드 폭에 맞춰 겹쳐 펼침. 칸 폭이 바뀌어도 양끝이 맞도록 겹침 간격만 변함, 첫 장이 맨 위
function ListShowcase({ covers }) {
    const shown = covers.slice(0, 5)
    const last = Math.max(shown.length - 1, 1)
    return (
        <div>
            <div className="relative h-20 [--cover:80px] sm:h-24 sm:[--cover:96px]">
                {shown.map((cover, index) => (
                    <img
                        key={`${cover}-${index}`}
                        src={big(cover)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        style={{ left: `calc(${index} * (100% - var(--cover)) / ${last})`, zIndex: shown.length - index }}
                        className="absolute top-0 h-[var(--cover)] w-[var(--cover)] rounded-lg bg-mb-surface-2 object-cover shadow-md ring-2 ring-mb-surface"
                    />
                ))}
            </div>
            <p className="mt-3 text-title font-semibold text-mb-text">{SAMPLE_LIST.title}</p>
            <p className="text-sm text-mb-text-2">곡 {SAMPLE_LIST.count}개</p>
        </div>
    )
}

// 방금 고른 장르 칩과 평가한 곡 표지를 엮은 완료 묶음
function PersonalSummary({ genres, mine }) {
    if (genres.length === 0 && mine.length === 0) return null
    const covers = mine.filter((review) => review.songImageUrl).slice(0, MAX_MINE)
    return (
        <div className="space-y-4">
            {genres.length > 0 && (
                <ul aria-label="고른 장르" className="flex flex-wrap gap-1.5">
                    {genres.map((genre) => (
                        <li
                            key={genre.code}
                            style={{ backgroundImage: genreGradient(genre.code) }}
                            className="inline-flex h-8 items-center rounded-full px-3 text-sm font-semibold text-mb-text ring-1 ring-black/[0.05]"
                        >
                            {genre.label}
                        </li>
                    ))}
                </ul>
            )}
            {mine.length > 0 && (
                <div className="flex items-center gap-3">
                    {covers.length > 0 && (
                        <ul aria-hidden="true" className="flex">
                            {covers.map((review, index) => (
                                <li key={review.id} className={index > 0 ? '-ml-3' : ''} style={{ zIndex: covers.length - index }}>
                                    <img src={big(review.songImageUrl)} alt="" className="h-11 w-11 rounded-md object-cover ring-2 ring-mb-surface" />
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="text-sm font-semibold text-mb-text">{mine.length}곡 평가</p>
                </div>
            )}
        </div>
    )
}

export default function StepTour({ me, onLeave }) {
    const [popular, setPopular] = useState([])
    const [mine, setMine] = useState([])
    const [genreLabels, setGenreLabels] = useState([])

    useEffect(() => {
        let active = true
        api.get('/api/songs/popular?size=16')
            .then((response) => {
                if (!active) return
                // 같은 앨범의 곡은 표지가 같아 부채에 같은 그림이 겹치지 않도록 표지 주소로 거름
                const seen = new Set()
                setPopular((response.data.content || []).filter((song) => {
                    if (!song.imageUrl || seen.has(song.imageUrl)) return false
                    seen.add(song.imageUrl)
                    return true
                }))
            })
            .catch((error) => logError('예시 표지를 불러오지 못했습니다.', error))
        api.get('/api/users/me/reviews')
            .then((response) => {
                if (!active) return
                setMine(ratedSongs(response.data))
            })
            .catch((error) => logError('내 평가를 불러오지 못했습니다.', error))
        fetchGenres()
            .then((list) => {
                if (!active) return
                const picked = new Set(me.preferredGenres || [])
                setGenreLabels(list.filter((genre) => picked.has(genre.code)))
            })
            .catch((error) => logError('장르 목록을 불러오지 못했습니다.', error))
        return () => { active = false }
    }, [me.preferredGenres])

    return (
        <StepFrame
            title={`${me.username}님의 음악 공간이 준비됐어요`}
            description="고른 장르와 평가한 곡은 디깅과 음악 추천에 반영됩니다. 이런 것들도 바로 해 볼 수 있습니다."
            aside={<PersonalSummary genres={genreLabels} mine={mine} />}
        >
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <BentoCard
                    title="디깅"
                    description="모르는 곡을 30초씩 듣고 골라 보세요"
                    linkLabel="디깅 시작"
                    to="/dig"
                    onLeave={onLeave}
                    tint="linear-gradient(160deg, #d9f5ea 0%, #ffffff 75%)"
                    className="md:col-span-2"
                >
                    <DigShowcase songs={popular.slice(7, 7 + ARC_SLOTS.length)} />
                </BentoCard>
                <BentoCard
                    title="곡 리뷰와 별점"
                    description="별점 분포와 한 줄 평을 한눈에"
                    linkLabel="음악 찾기"
                    to="/songs"
                    onLeave={onLeave}
                    tint="linear-gradient(160deg, #fff3cf 0%, #ffffff 75%)"
                    className="md:col-span-2"
                >
                    <ReviewShowcase cover={popular[0]?.imageUrl} />
                </BentoCard>
                <BentoCard
                    title="커뮤니티"
                    description="곡을 첨부해 이야기해 보세요"
                    linkLabel="커뮤니티"
                    to="/community"
                    onLeave={onLeave}
                    tint="linear-gradient(160deg, #e3ecff 0%, #ffffff 75%)"
                >
                    <PostShowcase song={popular[1]} />
                </BentoCard>
                <BentoCard
                    title="나중에 듣기와 리스트"
                    description="마음에 든 곡을 묶어 보세요"
                    linkLabel="리스트"
                    to="/lists"
                    onLeave={onLeave}
                    tint="linear-gradient(160deg, #f1e6ff 0%, #ffffff 75%)"
                >
                    <ListShowcase covers={popular.slice(2, 7).map((song) => song.imageUrl)} />
                </BentoCard>
            </ul>
        </StepFrame>
    )
}
