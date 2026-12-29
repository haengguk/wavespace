import { useRef } from 'react'
import { Check } from 'lucide-react'
import { Button, ErrorNotice, Skeleton } from '../ui'
import { coverAt } from '../../utils/coverUrl'
import { FALLBACK_ICON, GENRE_ICONS } from './genreMood'

// 장르 수가 줄의 배수가 아니어도 타일 폭은 그대로 두고 마지막 줄만 가운데로 모으도록 격자 대신 줄바꿈
const LIST = 'flex flex-wrap justify-center gap-3'
const TILE_WIDTH = 'w-[calc((100%-12px)/2)] sm:w-[calc((100%-24px)/3)] xl:w-[calc((100%-36px)/4)]'
// 1024px은 4줄이라 재생 막대가 열린 768px 높이에도 스크롤 없이 들어가도록 조금 낮게.
// 1280px부터는 3줄이 화면 높이(위아래 줄과 여백 250px 제외)를 채우도록 커지되, 폭에 견줘 세로로 길어지지 않는 데까지만
const TILE_HEIGHT = 'h-[104px] sm:h-28 lg:h-[108px] xl:h-[clamp(116px,min(calc((100dvh-var(--mb-player-h)-250px)/3),12.2vw),200px)]'
// 커버 크기는 타일 높이의 비율
const COVER = 'aspect-square rounded-lg object-cover ring-2 transition-transform duration-300 ease-[var(--mb-spring-soft)] motion-reduce:transition-none'

const tileImage = (url) => coverAt(url, 200)

// 회색 평면 타일. 고르면 검정 면으로 뒤집히고 체크 원이 참(색만으로 구분하지 않도록 모양도 바뀜).
// 오른쪽 아래에 그 장르 인기 곡 커버 두 장을 기울여 얹고 타일 밖은 잘라 냄. 올리거나 고르면 살짝 벌어짐
function GenreTile({ genre, on, covers, onToggle }) {
    const Icon = GENRE_ICONS[genre.code] ?? FALLBACK_ICON
    const [front, back] = covers
    const edge = on ? 'ring-mb-text' : 'ring-mb-surface-2'
    return (
        <li className={TILE_WIDTH}>
            <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={onToggle}
                className={`group relative block w-full overflow-hidden rounded-[18px] [container-type:size] text-left transition-colors duration-200 ${TILE_HEIGHT} ${on ? 'bg-mb-text text-white' : 'bg-mb-surface-2 text-mb-text'}`}
            >
                {/* 단추 안 내용은 기본으로 세로 가운데라 위에 못 박음. 아이콘은 체크 원과 같은 줄, 이름은 그 아래 줄에서 타일 폭을 다 씀 */}
                <Icon className="absolute left-3.5 top-3.5 z-[2] h-4 w-4 2xl:left-4 2xl:top-4 2xl:h-5 2xl:w-5" aria-hidden="true" />
                <span className="absolute inset-x-3.5 top-[38px] z-[2] truncate text-title font-bold leading-tight 2xl:inset-x-4 2xl:top-12 2xl:text-lead">
                    {genre.label}
                </span>
                {front && (
                    <span aria-hidden="true" className="absolute -bottom-[12.5cqh] right-1.5 flex items-end">
                        {back && (
                            <img
                                src={tileImage(back)}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className={`h-[44cqh] ${COVER} ${edge} ${on ? '-translate-y-0.5 translate-x-2.5 -rotate-[10deg]' : 'translate-x-5 -rotate-6 [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:translate-x-2.5 [@media(hover:hover)]:group-hover:-rotate-[10deg]'}`}
                            />
                        )}
                        <img
                            src={tileImage(front)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className={`relative h-[53cqh] ${COVER} ${edge} ${on ? '-translate-y-1 rotate-[9deg]' : 'rotate-6 [@media(hover:hover)]:group-hover:-translate-y-1 [@media(hover:hover)]:group-hover:rotate-[9deg]'}`}
                        />
                    </span>
                )}
                <span
                    aria-hidden="true"
                    className={`absolute right-2.5 top-2.5 z-[2] flex h-6 w-6 items-center justify-center rounded-full bg-mb-surface text-mb-text transition-shadow duration-200 ${on ? '' : 'shadow-[inset_0_0_0_1px_var(--mb-input-border)]'}`}
                >
                    {on && <Check key="on" className="mb-pop h-3.5 w-3.5" strokeWidth={3} />}
                </span>
            </button>
        </li>
    )
}

// picked: 고른 장르 코드(최근 것이 앞). 고른 값과 저장은 스테이지도 함께 쓰도록 OnboardingPage가 맡음
export default function StepGenres({ genres, state, picked, art, onToggle, onClear, onRetry }) {
    const listRef = useRef(null)

    // 누른 단추가 사라지므로 초점을 첫 타일로
    const clear = () => {
        onClear()
        listRef.current?.querySelector('[role="checkbox"]')?.focus()
    }

    if (state === 'error') {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>장르 목록을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="px-3" onClick={onRetry}>다시 시도</Button>
            </div>
        )
    }

    return (
        <>
            {/* 단추가 생기고 사라져도 타일이 움직이지 않도록 줄 높이 유지 */}
            <div className="-mt-2 mb-1 flex h-9 items-center justify-end lg:mt-0">
                {picked.length > 0 && <Button variant="ghost" size="sm" className="-mr-2" onClick={clear}>모두 해제</Button>}
            </div>
            {state === 'loading' ? (
                <div aria-busy="true" className={LIST}>
                    {Array.from({ length: 12 }, (_, index) => (
                        <div key={index} className={`${TILE_WIDTH} ${TILE_HEIGHT}`}><Skeleton height="100%" borderRadius={18} containerClassName="block h-full" /></div>
                    ))}
                </div>
            ) : (
                <ul ref={listRef} aria-label="장르" className={LIST}>
                    {genres.map((genre) => (
                        <GenreTile
                            key={genre.code}
                            genre={genre}
                            on={picked.includes(genre.code)}
                            covers={art[genre.code]?.covers || []}
                            onToggle={() => onToggle(genre.code)}
                        />
                    ))}
                </ul>
            )}
        </>
    )
}
