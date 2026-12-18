import LandingCover from './LandingCover'
import PreviewButton from './PreviewButton'
import { subjectLine } from './landingData'
import { VISIBLE } from './useDigDeck'
import { leaveStyle, stackTransform } from '../../hooks/useSwipe'
import { genreLabel } from '../../utils/genreLabel'

const STAMPS = {
    right: { label: '담기', className: 'left-4 bg-mb-accent text-mb-accent-ink' },
    left: { label: '넘기기', className: 'right-4 bg-mb-surface text-mb-text ring-1 ring-inset ring-black/15' },
}

// 평소 불투명도 0. 끄는 동안은 useSwipe가 쓰고, 떠나는 카드에서는 고른 쪽만 index.css가 100%로
function Stamp({ dir }) {
    const stamp = STAMPS[dir]
    return (
        <span
            aria-hidden="true"
            data-stamp={dir}
            className={`mb-dig-stamp pointer-events-none absolute top-4 rounded-full px-3.5 py-1 text-body font-bold ${stamp.className}`}
        >
            {stamp.label}
        </span>
    )
}

function Card({ track, front }) {
    const meta = [genreLabel(track.genre), track.releaseYear].filter(Boolean).join(' · ')
    return (
        <article
            aria-label={front ? subjectLine(track) : undefined}
            className="flex h-full flex-col rounded-[22px] bg-mb-surface p-3 text-mb-text ring-1 ring-black/[0.08] sm:p-4"
        >
            <LandingCover src={track.cover} px={600} eager={front} className="aspect-square w-full rounded-[14px]" />
            <div className="mt-3 flex items-center gap-3 px-1 pb-1">
                <div className="min-w-0 flex-1">
                    <p className="truncate text-lead font-bold">{track.title}</p>
                    <p className="truncate text-body text-mb-text-2">{track.artist}{meta && ` · ${meta}`}</p>
                </div>
                {front && <PreviewButton track={track} size={44} />}
            </div>
        </article>
    )
}

// 겹친 카드 더미. 앞 카드만 끌기·재생을 받고 뒤 카드는 생김새만
export default function DigDeck({ deck, hintId, className = '' }) {
    const { visible, returning, leaving, swipe, deckRef, onKeyDown } = deck
    return (
        <div
            ref={deckRef}
            tabIndex={0}
            role="group"
            aria-roledescription="카드 더미"
            aria-label="디깅 카드"
            aria-describedby={hintId}
            onKeyDown={onKeyDown}
            className={`mb-dig-deck lv-focus relative grid [grid-template-areas:'deck'] rounded-[22px] pb-5 [--dig-stack:10px] ${className}`}
        >
            {visible.map((track, depth) => {
                const isFront = depth === 0
                const back = returning === 'right' ? '60%' : '-60%'
                return (
                    <div
                        key={track.id}
                        className={`mb-dig-card relative min-w-0 touch-pan-y [grid-area:deck] ${isFront && returning ? 'lv-return' : ''}`}
                        data-front={isFront || undefined}
                        data-depth={isFront ? undefined : depth}
                        style={isFront
                            ? { zIndex: VISIBLE, '--from-x': back, '--from-r': returning === 'right' ? '10deg' : '-10deg' }
                            : { transform: stackTransform(depth), zIndex: VISIBLE - depth }}
                        inert={!isFront}
                        aria-hidden={isFront ? undefined : true}
                        {...(isFront ? swipe : {})}
                    >
                        <Card track={track} front={isFront} />
                        {isFront && (
                            <>
                                <Stamp dir="right" />
                                <Stamp dir="left" />
                            </>
                        )}
                    </div>
                )
            })}
            {leaving && (
                <div
                    key={`leaving-${leaving.key}`}
                    data-dir={leaving.dir}
                    className="mb-dig-leave relative min-w-0 [grid-area:deck]"
                    style={{ zIndex: VISIBLE + 1, ...leaveStyle(leaving.from) }}
                    inert
                    aria-hidden="true"
                >
                    <Card track={leaving.card} />
                    <Stamp dir={leaving.dir} />
                </div>
            )}
        </div>
    )
}
