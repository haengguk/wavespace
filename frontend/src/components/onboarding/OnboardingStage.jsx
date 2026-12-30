import { Star } from 'lucide-react'
import { coverAt } from '../../utils/coverUrl'
import { formatAverage, formatRating } from '../../utils/rating'
import { Avatar } from '../ui'

export const GOAL = 3
// 이만큼 평가하면 넘어가도 좋다고 안내. 막지는 않음
const ENOUGH = 5

const MAX_CHIPS = 5
const MAX_FACES = 4
// 커버 부채에서 가운데부터 좌우로 번갈아 채우는 칸
const ARC_SLOTS = [0, -1, 1, -2, 2]

// 미리보기 묶음. 좁으면 커버 | 글 한 줄, 1024px부터 글이 제목에 붙고 남은 높이는 모두 커버(StageCovers)가 씀
const PREVIEW = 'min-w-0 lg:flex lg:flex-1 lg:flex-col'
const ROW = 'flex flex-row-reverse items-center justify-end gap-4 lg:flex-1 lg:flex-col lg:items-stretch lg:justify-start'

// 스테이지에서 가장 크게 보이는 커버는 화면 폭의 20%쯤. 좁은 화면은 44px
const artProps = (url) => ({ src: coverAt(url, 300), srcSet: `${coverAt(url, 300)} 300w, ${coverAt(url, 600)} 600w`, sizes: '(min-width: 1024px) 20vw, 44px' })

// 스테이지 글과 미리보기. 1024px부터 글은 로고 바로 아래에서 시작해 단계가 바뀌어도 제목 자리가 같고, 커버가 나머지를 채움.
// 좁으면 위아래, 640px부터 좌우.
// 단계가 바뀌면 이 제목으로 초점 이동(OnboardingPage)
export function StageBody({ title, description, badge, children }) {
    return (
        <div className="flex flex-1 flex-col gap-3.5 sm:max-lg:flex-row sm:max-lg:items-center sm:max-lg:justify-between sm:max-lg:gap-8 lg:gap-[clamp(16px,3.2cqh,28px)]">
            <div className="min-w-0 sm:max-lg:flex-1 lg:pt-[clamp(24px,5cqh,44px)]">
                {badge && <div className="mb-stage-badge mb-4">{badge}</div>}
                <h1 id="onboarding-title" tabIndex={-1} className="text-stat font-bold leading-[1.3] text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] focus-visible:outline-none sm:text-headline-sm lg:text-headline lg:leading-[1.25] 2xl:text-display-sm min-[1800px]:text-display-md">
                    {title}
                </h1>
                {description && <p className="mt-1.5 max-w-[44ch] text-sm leading-normal text-mb-text-2 [text-wrap:pretty] lg:mt-3 lg:[text-wrap:balance] lg:text-body lg:leading-relaxed">{description}</p>}
            </div>
            <div className={`${PREVIEW} sm:max-lg:max-w-[50%] sm:max-lg:shrink-0`}>{children}</div>
        </div>
    )
}

// 다섯 칸은 그대로 두고 커버가 바뀐 칸의 그림만 서서히 나타남
function StageArc({ covers, className = '' }) {
    return (
        <div aria-hidden="true" className={`mb-stage-covers ${className}`}>
            <div className="mb-cover-arc mb-stage-arc">
                {ARC_SLOTS.slice(0, covers.length).map((slot, index) => (
                    <span key={slot} style={{ '--i': slot, '--d': Math.abs(slot), '--n': index }}>
                        <img key={covers[index]} {...artProps(covers[index])} alt="" decoding="async" className="mb-fade-in h-full w-full object-cover outline outline-1 outline-offset-[-1px] outline-black/[0.08]" />
                    </span>
                ))}
            </div>
        </div>
    )
}

function Chips({ labels, label, className = '' }) {
    const rest = labels.length - MAX_CHIPS
    return (
        <ul aria-label={label} className={`flex-wrap gap-1.5 ${className}`}>
            {labels.slice(0, MAX_CHIPS).map((text) => (
                <li key={text} className="inline-flex h-8 items-center rounded-full bg-mb-surface-2 px-3 text-sm font-semibold text-mb-text">{text}</li>
            ))}
            {rest > 0 && (
                <li className="inline-flex h-8 items-center rounded-full bg-mb-surface-2 px-3 text-sm font-semibold text-mb-text">
                    <span aria-hidden="true">+{rest}</span>
                    <span className="sr-only">외 {rest}개</span>
                </li>
            )}
        </ul>
    )
}

// 1단계. 고를 때마다 부채·개수·장르 칩이 바뀜. 칩 두 줄 자리를 비워 두어 고르는 동안 부채가 오르내리지 않음
export function GenreStage({ covers, labels }) {
    return (
        <div className={ROW}>
            <div>
                <p aria-live="polite" className="text-title font-semibold text-mb-text lg:text-lead">{labels.length}개 선택됨</p>
                <div className="hidden lg:mt-2.5 lg:block lg:min-h-[70px]">
                    {labels.length > 0
                        ? <Chips label="고른 장르" labels={labels} className="flex" />
                        : <p className="text-sm text-mb-text-2">고른 장르가 여기에 모입니다.</p>}
                </div>
            </div>
            <StageArc covers={covers} />
        </div>
    )
}

const rateGuide = (count) => {
    if (count < GOAL) return { lines: ['평가한 곡이 많을수록', '취향에 맞는 곡을 찾기 쉬워집니다.'] }
    if (count < ENOUGH) return { lines: ['디깅을 시작할 수 있습니다.', '더 평가하면 추천이 넓어집니다.'], short: '디깅할 수 있습니다.' }
    return { lines: ['충분합니다.', '다음으로 넘어가도 좋습니다.'], short: '넘어가도 좋습니다.' }
}

// 안내가 바뀔 때 줄 수가 달라지면 커버와 곡 목록이 밀리므로 1024px부터는 늘 두 줄(lines), 좁으면 늘 한 줄(short).
// 360px 미만은 커버 옆에 한 줄 자리가 없어 뺌
function RateGuide({ count }) {
    const { lines, short } = rateGuide(count)
    return (
        <p className="text-base leading-6 text-mb-text-2 max-[359px]:hidden lg:mt-1.5 lg:text-lead lg:leading-7">
            {short && <span className="lg:hidden">{short}</span>}
            <span className="hidden lg:inline">
                <span className="block">{lines[0]}</span> <span className="block">{lines[1]}</span>
            </span>
        </p>
    )
}

// 2단계. 최근 평가한 세 곡이 왼쪽부터 한 칸씩 참. 1024px부터는 방금 평가한 곡이 큰 칸이고 앞의 두 곡이 오른쪽 작은 칸에 최근 순
export function RateStage({ rated }) {
    const count = rated.length
    const recent = rated.slice(0, GOAL).reverse()
    return (
        <div className={ROW}>
            {/* 좁은 화면에서 개수만 있을 때도 안내까지 두 줄인 높이 유지. 제목과 나란한 640px부터는 제목 줄 수가 바뀌지 않도록 폭도 유지 */}
            <div aria-live="polite" className="flex min-h-12 min-w-0 flex-col justify-center sm:max-lg:min-w-[124px]">
                <p className="text-lead font-semibold leading-6 text-mb-text lg:text-section">
                    {count < GOAL ? `${count} / ${GOAL}곡 평가됨` : `${count}곡 평가됨`}
                </p>
                <RateGuide count={count} />
            </div>
            <div className="mb-stage-covers shrink-0">
                <ul aria-label="최근 평가한 곡" className="mb-stage-slots">
                    {Array.from({ length: GOAL }, (_, slot) => {
                        const song = recent[slot]
                        const rank = song ? recent.length - 1 - slot : slot
                        if (!song) {
                            return (
                                <li key={`empty-${slot}`} aria-hidden="true" data-lead={rank === 0 || undefined} style={{ '--rank': rank }}>
                                    <span className="block h-full w-full rounded-[inherit] bg-mb-surface-2 shadow-[inset_0_0_0_1px_var(--mb-border)]" />
                                </li>
                            )
                        }
                        return (
                            <li key={song.trackId} data-lead={rank === 0 || undefined} style={{ '--rank': rank }} className="bg-mb-surface-2">
                                {song.imageUrl && <img {...artProps(song.imageUrl)} alt="" decoding="async" className="mb-fade-in h-full w-full object-cover" />}
                                <span key={song.rating} className="mb-pop absolute right-2 top-2 hidden items-center gap-1 rounded-full bg-mb-star px-2 py-0.5 text-sm font-bold text-[var(--mb-ink)] lg:inline-flex">
                                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                                    <span className="sr-only">별점 </span>
                                    {formatRating(song.rating)}
                                </span>
                                <span className="sr-only">{song.title}</span>
                            </li>
                        )
                    })}
                </ul>
            </div>
        </div>
    )
}

// 3단계. 팔로우 전에는 지금까지 고른 커버, 팔로우하면 그 사람들의 얼굴과 최근 커버(covers). people은 최근에 팔로우한 사람이 앞
export function FollowStage({ people, covers }) {
    const rest = people.length - MAX_FACES
    return (
        <>
            {/* 개수가 바뀔 때 읽히도록 처음부터 자리를 둠 */}
            <p className="sr-only" aria-live="polite">{people.length > 0 ? `${people.length}명 팔로우함` : ''}</p>
            {people.length === 0 ? (
                <CoverStage covers={covers}>팔로우한 사람의 새 평가가 홈의 ‘팔로잉’ 탭에 모입니다.</CoverStage>
            ) : (
                <div className="lg:flex lg:flex-1 lg:flex-col lg:gap-4">
                    <div className="flex items-center gap-3 lg:min-h-[52px]">
                        <ul aria-label="팔로우한 사람" className="flex shrink-0">
                            {people.slice(0, MAX_FACES).map((person, index) => (
                                <li key={person.id} className={`relative rounded-full shadow-[0_0_0_2px_var(--mb-stage-bg)] ${index > 0 ? '-ml-3' : ''}`} style={{ zIndex: MAX_FACES - index }}>
                                    <Avatar name={person.username} path={person.avatarPath} size={44} />
                                    <span className="sr-only">{person.username}</span>
                                </li>
                            ))}
                            {rest > 0 && (
                                <li className="relative -ml-3 flex size-11 items-center justify-center rounded-full bg-[var(--mb-stage-bg)] shadow-[0_0_0_2px_var(--mb-stage-bg)]">
                                    <span className="flex size-full items-center justify-center rounded-full bg-mb-surface-2 pl-2 text-sm font-semibold text-mb-text">
                                        <span aria-hidden="true">+{rest}</span>
                                        <span className="sr-only">외 {rest}명</span>
                                    </span>
                                </li>
                            )}
                        </ul>
                        <p aria-hidden="true" className="text-title font-semibold text-mb-text lg:text-lead">{people.length}명 팔로우함</p>
                    </div>
                    <StageArc covers={covers} className="max-lg:!hidden" />
                </div>
            )}
        </>
    )
}

// 팔로우 전이거나 추천할 사람이 없을 때의 3단계. 빈 얼굴 자리 대신 지금까지 고른 커버를 보임.
// 글이 한 문장이라 길어서 360px 미만에서는 글 칸이 남도록 커버를 세 장만
export function CoverStage({ covers, children }) {
    return (
        <div className={ROW}>
            <p className="min-w-0 text-sm text-mb-text-2 lg:min-h-[52px] lg:text-body lg:leading-relaxed">{children}</p>
            <StageArc covers={covers} className="max-[359px]:[&_span:nth-child(n+4)]:hidden" />
        </div>
    )
}

// 4단계 요약. 0인 항목은 빼고, 남긴 것이 하나도 없으면 무엇을 기준으로 시작하는지 알림
export function FinishStage({ covers, labels, rated, followCount }) {
    const average = rated.length > 0 ? rated.reduce((sum, song) => sum + Number(song.rating), 0) / rated.length : 0
    const stats = [
        labels.length > 0 && { key: '장르', value: `${labels.length}개` },
        rated.length > 0 && { key: '평가', value: `${rated.length}곡` },
        rated.length > 0 && { key: '평균 별점', value: formatAverage(average) },
        followCount > 0 && { key: '팔로우', value: `${followCount}명` },
    ].filter(Boolean)
    return (
        <div className={ROW}>
            <div className="min-w-0">
                {stats.length > 0 ? (
                    <dl className="flex flex-wrap gap-x-4 gap-y-0.5 lg:gap-x-6">
                        {stats.map((stat) => (
                            <div key={stat.key} className="flex items-baseline gap-1.5 lg:flex-col-reverse lg:gap-0">
                                <dt className="text-sm text-mb-text-2">{stat.key}</dt>
                                <dd className="text-sm font-semibold text-mb-text lg:text-lead">{stat.value}</dd>
                            </div>
                        ))}
                    </dl>
                ) : <p className="text-sm text-mb-text-2 lg:text-body">인기 곡 기준으로 시작합니다.</p>}
                {labels.length > 0 && <Chips label="고른 장르" labels={labels} className="mt-3 hidden lg:flex" />}
            </div>
            <StageArc covers={covers} />
        </div>
    )
}
