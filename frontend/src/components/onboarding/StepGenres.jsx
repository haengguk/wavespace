import { useEffect, useState } from 'react'
import { AudioWaveform, Clapperboard, Disc3, Glasses, Guitar, Heart, MicVocal, Music2, Piano, Radio, Sparkles, TreePine, X } from 'lucide-react'
import api from '../../api/axios'
import { Button, Card, ErrorNotice, Skeleton } from '../ui'
import { logError } from '../../utils/logError'
import { StepFrame } from './OnboardingLayout'

const GENRE_ICONS = {
    KPOP: Sparkles,
    POP: MicVocal,
    HIPHOP: Radio,
    RNB: Glasses,
    ROCK: Guitar,
    ALTERNATIVE: Disc3,
    ELECTRONIC: AudioWaveform,
    BALLAD: Heart,
    JAZZ: Music2,
    CLASSICAL: Piano,
    SOUNDTRACK: Clapperboard,
    FOLK: TreePine,
}

export default function StepGenres({ me, updateMe, saveRef, dirtyRef, singleStep = false }) {
    const [genres, setGenres] = useState([])
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)
    const [selected, setSelected] = useState(() => new Set(me.preferredGenres || []))

    useEffect(() => {
        let active = true
        api.get('/api/genres/preferred')
            .then((response) => {
                if (!active) return
                setGenres(response.data)
                setState('ready')
            })
            .catch((error) => {
                logError('장르 목록을 불러오지 못했습니다.', error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [retryKey])

    useEffect(() => {
        if (dirtyRef) {
            const initial = new Set(me.preferredGenres || [])
            dirtyRef.current = selected.size !== initial.size || [...selected].some((code) => !initial.has(code))
        }
        saveRef.current = async () => {
            if (state !== 'ready') return
            const codes = genres.map((genre) => genre.code).filter((code) => selected.has(code))
            const response = await api.put('/api/users/me/genres', { genres: codes })
            updateMe({ preferredGenres: response.data.genres })
        }
        return () => {
            saveRef.current = null
            if (dirtyRef) dirtyRef.current = false
        }
    })

    const toggle = (code) => {
        setSelected((prev) => {
            const next = new Set(prev)
            if (next.has(code)) next.delete(code)
            else next.add(code)
            return next
        })
    }

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    return (
        <StepFrame
            title="좋아하는 장르를 골라 주세요"
            description={singleStep
                ? '고른 장르는 디깅과 음악 추천에 반영됩니다. 여러 개를 고를 수 있습니다.'
                : '고른 장르의 곡을 다음 단계에서 먼저 보여 드립니다. 여러 개를 고를 수 있습니다.'}
            aside={<p aria-live="polite" className="text-title font-semibold text-mb-text">{selected.size}개 선택됨</p>}
        >
            <Card className="p-3 sm:p-4">
                {state === 'loading' && (
                    <div aria-busy="true" className="space-y-2">
                        {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} height={64} borderRadius={12} />)}
                    </div>
                )}
                {state === 'error' && (
                    <div className="flex items-center gap-2 p-2">
                        <ErrorNotice>장르 목록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="px-3" onClick={retry}>다시 시도</Button>
                    </div>
                )}
                {state === 'ready' && (
                    <ul aria-label="장르" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {genres.map((genre) => {
                            const Icon = GENRE_ICONS[genre.code] || Music2
                            const on = selected.has(genre.code)
                            return (
                                <li key={genre.code}>
                                    <button
                                        type="button"
                                        role="checkbox"
                                        aria-checked={on}
                                        onClick={() => toggle(genre.code)}
                                        className={`flex h-16 w-full items-center gap-4 rounded-lg px-3 text-left transition-colors duration-[var(--mb-dur-2)] ${on ? 'bg-mb-accent-soft' : 'hover:bg-mb-surface-2'}`}
                                    >
                                        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--mb-dur-2)] ${on ? 'bg-mb-accent text-white' : 'bg-mb-surface-2 text-mb-text-2'}`}>
                                            <Icon key={on ? 'on' : 'off'} className={`h-5 w-5 ${on ? 'mb-pop' : ''}`} aria-hidden="true" />
                                        </span>
                                        <span className="min-w-0 flex-1 truncate text-base font-semibold text-mb-text">{genre.label}</span>
                                        {on && (
                                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-mb-surface text-mb-text-2" aria-hidden="true">
                                                <X className="h-3.5 w-3.5" />
                                            </span>
                                        )}
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </Card>
        </StepFrame>
    )
}
