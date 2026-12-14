import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import LandingCover from './LandingCover'
import { stripTracks, subjectLine } from './landingData'
import usePreviewToggle from './usePreviewToggle'

// 올리거나 초점이 온 커버에서 멀수록 덜 들림(14 → 7 → 3px)
const LIFT = [14, 7, 3]

function StripCover({ track, index, lift, onAim, hiddenOnPhone }) {
    const { available, playing, toggle } = usePreviewToggle(track)
    return (
        <li className={`shrink-0 ${hiddenOnPhone ? 'hidden sm:block' : ''}`}>
            <button
                type="button"
                onClick={toggle}
                disabled={!available}
                aria-pressed={available ? playing : undefined}
                aria-label={!available ? `${subjectLine(track)} (미리듣기 없음)` : playing ? `${subjectLine(track)} 일시정지` : `${subjectLine(track)} 30초 미리듣기`}
                onPointerEnter={(event) => event.pointerType === 'mouse' && onAim(index)}
                onFocus={() => onAim(index)}
                onBlur={() => onAim(null)}
                className="lv-strip-cover block rounded-[12px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mb-text"
                style={{ '--lift': lift }}
            >
                <LandingCover
                    src={track.cover}
                    px={300}
                    className={`size-[60px] rounded-[12px] shadow-[0_16px_28px_-18px_rgba(0,0,0,0.5)] sm:size-[104px] lg:size-[120px] ${playing ? 'ring-2 ring-mb-text ring-offset-2' : ''}`}
                />
            </button>
        </li>
    )
}

export default function ClosingScene({ tracks }) {
    const covers = useMemo(() => stripTracks(tracks), [tracks])
    const [aim, setAim] = useState(null)
    const liftOf = (index) => (aim === null ? 0 : LIFT[Math.abs(index - aim)] ?? 0)

    return (
        <section aria-labelledby="lv-close-title" className="px-5 pb-24 pt-8 text-center md:px-10 md:pb-36">
            {covers.length > 0 && (
                <ul
                    aria-label="지금 인기 곡 미리듣기"
                    className="flex items-end justify-center gap-2 pt-4 sm:gap-3"
                    onPointerLeave={() => setAim(null)}
                >
                    {covers.map((track, index) => (
                        <StripCover
                            key={track.id}
                            track={track}
                            index={index}
                            lift={liftOf(index)}
                            onAim={setAim}
                            hiddenOnPhone={index === 0 || index === covers.length - 1}
                        />
                    ))}
                </ul>
            )}
            <h2 id="lv-close-title" className="mx-auto mt-14 max-w-[16em] break-keep text-display-md font-extrabold leading-[1.15] tracking-[-0.035em] text-mb-text md:mt-20 md:text-display-xl">
                오늘 들은 한 곡부터<br />남겨 보세요.
            </h2>
            <Link
                to="/signup"
                className="lv-press mt-10 inline-flex h-[58px] items-center rounded-full bg-mb-accent px-9 text-lg font-bold text-mb-accent-ink hover:bg-mb-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
            >
                지금 시작하기
            </Link>
            <p className="mt-4 text-body text-mb-text-2">구글 · 네이버 · 카카오로 바로 시작할 수 있습니다.</p>
        </section>
    )
}
