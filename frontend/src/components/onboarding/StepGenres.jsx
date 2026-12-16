import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import api from '../../api/axios'
import { Button, ErrorNotice, Skeleton } from '../ui'
import { logError } from '../../utils/logError'
import { fetchGenreCovers, fetchGenres, genreGradient, moodOf } from './genreMood'
import { StepFrame } from './OnboardingLayout'

const GRID = 'grid grid-cols-2 gap-3 md:grid-cols-4'

// 장르 무드 그라데이션 타일. 오른쪽 아래에 그 장르 인기 곡 커버 두 장을 기울여 얹고 타일 밖은 잘라 냄.
// 고르면 살짝 커지며 검정 고리와 체크 배지(색만으로 구분하지 않도록 배지 모양도 바뀜)
function GenreTile({ genre, on, covers, onToggle }) {
    const { icon: Icon } = moodOf(genre.code)
    const [front, back] = covers
    return (
        // 장르 수가 홀수면 마지막 타일이 두 칸을 채워 두 열·네 열 모두 줄 끝이 비지 않음(11개 기준)
        <li className="last:odd:col-span-2">
            <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={onToggle}
                style={{ backgroundImage: genreGradient(genre.code) }}
                className={`relative block h-[104px] w-full overflow-hidden rounded-2xl text-left transition-[transform,box-shadow] duration-300 ease-[var(--mb-spring-pop)] sm:h-28 ${on ? 'scale-[1.02] ring-2 ring-mb-text' : 'ring-1 ring-black/[0.05] [@media(hover:hover)]:hover:scale-[1.01]'}`}
            >
                {/* 단추 안 내용은 기본으로 세로 가운데라 위에 못 박음. 아이콘은 체크 배지와 같은 줄, 이름은 그 아래 줄에서
                    타일 폭을 다 써 1024px 4열(146px)에서도 '얼터너티브/인디'가 한 줄 */}
                <Icon className="absolute left-3.5 top-3.5 z-[2] h-4 w-4 text-mb-text" aria-hidden="true" />
                <span className="absolute inset-x-3.5 top-[38px] z-[2] truncate text-title font-bold leading-tight text-mb-text">
                    {genre.label}
                </span>
                {front && (
                    <span aria-hidden="true" className="absolute -bottom-4 right-1.5 flex items-end">
                        {back && (
                            <img
                                src={back.replace('100x100', '200x200')}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="h-12 w-12 -rotate-6 translate-x-5 rounded-lg object-cover shadow-lg sm:h-14 sm:w-14"
                            />
                        )}
                        <img
                            src={front.replace('100x100', '200x200')}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="relative h-14 w-14 rotate-6 rounded-lg object-cover shadow-lg sm:h-16 sm:w-16"
                        />
                    </span>
                )}
                <span
                    aria-hidden="true"
                    className={`absolute right-2.5 top-2.5 z-[2] flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-200 ${on ? 'bg-mb-text text-white' : 'bg-white/70 ring-1 ring-black/15'}`}
                >
                    {on && <Check key="on" className="mb-pop h-3.5 w-3.5" strokeWidth={3} />}
                </span>
            </button>
        </li>
    )
}

export default function StepGenres({ me, updateMe, saveRef, dirtyRef, singleStep = false, onGlow, onCount }) {
    const [genres, setGenres] = useState([])
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)
    const [selected, setSelected] = useState(() => new Set(me.preferredGenres || []))
    const [covers, setCovers] = useState({})

    useEffect(() => {
        let active = true
        fetchGenres()
            .then((list) => {
                if (!active) return
                setGenres(list)
                setState('ready')
                list.forEach((genre) => {
                    fetchGenreCovers(genre.code).then((urls) => {
                        if (active) setCovers((prev) => ({ ...prev, [genre.code]: urls }))
                    })
                })
            })
            .catch((error) => {
                logError('장르 목록을 불러오지 못했습니다.', error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [retryKey])

    const initial = me.preferredGenres || []
    const changed = selected.size !== initial.length || initial.some((code) => !selected.has(code))

    useEffect(() => {
        if (dirtyRef) {
            dirtyRef.current = changed
        }
        saveRef.current = async () => {
            if (state !== 'ready' || !changed) return
            const codes = genres.map((genre) => genre.code).filter((code) => selected.has(code))
            const response = await api.put('/api/users/me/genres', { genres: codes })
            updateMe({ preferredGenres: response.data.genres })
        }
        return () => {
            saveRef.current = null
            if (dirtyRef) dirtyRef.current = false
        }
    })

    // 광원은 가장 최근에 고른 장르 색, 다른 한쪽은 그 앞에 고른 장르 색. 다 풀면 기본 광원으로
    const toggle = (code) => {
        const next = new Set(selected)
        if (next.has(code)) next.delete(code)
        else next.add(code)
        setSelected(next)
        onCount?.(next.size)
        const order = [...next].reverse()
        onGlow?.(order.length > 0 ? [moodOf(order[0]).glow, moodOf(order[1] ?? order[0]).glow] : null)
    }

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    const count = <p aria-live="polite" className="text-title font-semibold text-mb-text">{selected.size}개 선택됨</p>

    return (
        <StepFrame
            title={me.onboardingCompleted || singleStep
                ? '좋아하는 장르를 골라 주세요'
                : <><span className="block [text-wrap:balance]">{me.username}님, 환영합니다.</span> <span className="block [text-wrap:balance]">좋아하는 장르부터 골라 주세요</span></>}
            description={singleStep
                ? '고른 장르는 디깅과 음악 추천에 반영됩니다. 여러 개를 고를 수 있습니다.'
                : '고른 장르의 곡을 다음 단계에서 먼저 보여 드립니다. 여러 개를 고를 수 있습니다.'}
            aside={count}
        >
            {state === 'loading' && (
                <div aria-busy="true" className={GRID}>
                    {Array.from({ length: 11 }, (_, index) => <Skeleton key={index} height={112} borderRadius={16} />)}
                </div>
            )}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>장르 목록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && (
                <ul aria-label="장르" className={GRID}>
                    {genres.map((genre) => (
                        <GenreTile
                            key={genre.code}
                            genre={genre}
                            on={selected.has(genre.code)}
                            covers={covers[genre.code] || []}
                            onToggle={() => toggle(genre.code)}
                        />
                    ))}
                </ul>
            )}
        </StepFrame>
    )
}
