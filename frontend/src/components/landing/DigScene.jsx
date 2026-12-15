import { useId, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Plus, RotateCcw, Undo2, X } from 'lucide-react'
import useCoverTone from '../../hooks/useCoverTone'
import LandingCover from './LandingCover'
import DigDeck from './DigDeck'
import StaggerGroup from './StaggerGroup'
import useDigDeck from './useDigDeck'
import { DIG_SIZE, digTracks, subjectLine } from './landingData'

function Tray({ saved, size }) {
    return (
        <div>
            <p className="text-body font-bold">
                담은 곡 <span className="tabular-nums">{saved.length}</span>
                <span className="lv-ink-2 font-medium"> / {size}</span>
            </p>
            <ul aria-label="담은 곡" className="mt-3 flex gap-2">
                {Array.from({ length: size }, (_, slot) => {
                    const track = saved[slot]
                    return (
                        <li key={track ? track.id : `empty-${slot}`} className="lv-slot size-12 shrink-0 overflow-hidden sm:size-14">
                            {track && (
                                <span className="lv-drop block size-full">
                                    <LandingCover src={track.cover} px={100} className="size-full rounded-[10px]" />
                                    <span className="sr-only">{subjectLine(track)}</span>
                                </span>
                            )}
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

// 덱 본체. 순번 → 카드 더미 → 넘기기·되돌리기·담기, 다 넘기면 결과와 가입 단추
function DigPlay({ deck, hintId, total }) {
    const { index, saved, history, done, decide, undo, restart } = deck
    return done ? (
        <div className="lv-swap mx-auto flex max-w-[360px] flex-col items-center text-center" role="status">
            <p className="text-display-sm font-extrabold tracking-[-0.02em] md:text-display">
                {saved.length > 0 ? `${saved.length}곡을 담았습니다` : '이번에는 담은 곡이 없습니다'}
            </p>
            <p className="lv-ink-2 mt-3 break-keep text-base leading-[1.6]">
                가입하면 내 별점을 바탕으로 매주 새 곡을 골라 드립니다.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={restart} className="lv-press lv-fill lv-focus inline-flex h-12 items-center gap-2 rounded-full px-5 text-base font-bold">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    다시 해 보기
                </button>
                <Link to="/signup" className="lv-press lv-btn lv-focus inline-flex h-12 items-center rounded-full px-6 text-base font-bold">
                    가입하고 디깅 시작하기
                </Link>
            </div>
        </div>
    ) : (
        // 단추 세 개는 카드 폭(280px)보다 넓으므로 카드 칸 밖의 줄에 둠
        <div>
            <div className="mx-auto max-w-[280px] sm:max-w-[340px]">
                <p className="lv-ink-2 mb-3 text-center text-body font-semibold tabular-nums">
                    {Math.min(index + 1, total)} / {total}
                </p>
                <DigDeck deck={deck} hintId={hintId} />
                <p id={hintId} className="sr-only">왼쪽 화살표는 넘기기, 오른쪽 화살표는 담기, 백스페이스는 되돌리기입니다.</p>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 max-[389px]:gap-1.5">
                <button type="button" onClick={() => decide('left')} className="lv-press lv-fill lv-focus inline-flex h-12 items-center gap-1.5 rounded-full px-5 text-base font-bold max-[389px]:px-3.5">
                    <X aria-hidden="true" className="size-[18px]" strokeWidth={2.5} />
                    넘기기
                </button>
                <button
                    type="button"
                    onClick={undo}
                    disabled={history.length === 0}
                    className="lv-press lv-fill lv-focus inline-flex h-12 items-center gap-1.5 rounded-full px-4 text-base font-bold disabled:opacity-40 max-[389px]:px-3.5"
                >
                    <Undo2 aria-hidden="true" className="size-[18px]" strokeWidth={2.25} />
                    되돌리기
                </button>
                <button type="button" onClick={() => decide('right')} className="lv-press lv-btn lv-focus inline-flex h-12 items-center gap-1.5 rounded-full px-5 text-base font-bold max-[389px]:px-3.5">
                    <Plus aria-hidden="true" className="size-[18px]" strokeWidth={2.5} />
                    담기
                </button>
            </div>
        </div>
    )
}

// 스크린리더용 한 줄. 방향키·끌기·단추 어느 쪽으로 판단해도 지금 덱 상태에서 바로 만듦
function announcement({ cards, index, history, returning, front }) {
    const total = cards.length
    if (returning) return front ? `되돌렸습니다. ${subjectLine(front)}, ${index + 1} / ${total}` : ''
    if (history.length === 0) return ''
    const last = cards[index - 1]
    const result = `${subjectLine(last)} ${history[history.length - 1] === 'right' ? '담음' : '넘김'}.`
    return front ? `${result} 다음 곡 ${subjectLine(front)}, ${index + 1} / ${total}` : result
}

// 예시 카드를 아직 못 받았거나(loading) 받을 수 없을 때(empty)의 덱 자리
function DeckFallback({ status }) {
    if (status === 'loading') {
        return <div aria-hidden="true" className="lv-fill mx-auto h-[440px] max-w-[280px] rounded-[22px] motion-safe:animate-pulse sm:max-w-[340px]" />
    }
    return (
        <div className="mx-auto flex max-w-[360px] flex-col items-center text-center">
            <p className="lv-ink-2 break-keep text-base leading-[1.6]">지금은 예시 카드를 불러올 수 없습니다.</p>
            <Link to="/signup" className="lv-press lv-btn lv-focus mt-6 inline-flex h-12 items-center rounded-full px-6 text-base font-bold">
                가입하고 디깅 시작하기
            </Link>
        </div>
    )
}

export default function DigScene({ tracks, status = 'ready' }) {
    const cards = useMemo(() => digTracks(tracks), [tracks])
    const deck = useDigDeck(cards)
    const hintId = useId()
    const { saved, front } = deck
    const hasCards = cards.length > 0
    // 다 넘긴 뒤에도 바탕은 마지막 카드 색을 유지해 결과가 같은 무대 위에 남음
    const toneTrack = front ?? cards[cards.length - 1] ?? null
    const { tone } = useCoverTone(toneTrack?.cover ?? null)

    return (
        <section id="dig" aria-labelledby="lv-dig-title" className="lv-tone scroll-mt-16" style={tone.vars} data-tone={tone.tone}>
            {/* 휴대폰은 글 → 덱 → 트레이, 데스크톱은 왼쪽에 글과 트레이, 오른쪽에 덱 */}
            <StaggerGroup className="mx-auto grid max-w-[1200px] gap-x-16 gap-y-10 px-5 py-20 [grid-template-areas:'text'_'deck'_'tray'] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:px-10 md:py-28 md:[grid-template-areas:'text_deck'_'tray_deck']">
                <div className="[grid-area:text] md:self-end">
                    <h2 id="lv-dig-title" style={{ '--i': 0 }} className="lv-st break-keep text-display-sm font-extrabold leading-[1.18] tracking-[-0.03em] md:text-display-lg">
                        한 장씩 넘기며<br />디깅하세요.
                    </h2>
                    <p style={{ '--i': 1 }} className="lv-st lv-ink-2 mt-4 max-w-[28rem] break-keep text-lead leading-[1.65]">
                        오른쪽으로 넘기면 담고, 왼쪽으로 넘기면 지나갑니다. 카드마다 30초 미리듣기가 있어 들어 보고 고를 수 있습니다.
                    </p>
                </div>

                {hasCards && (
                    <div style={{ '--i': 2 }} className="lv-st flex justify-center [grid-area:tray] md:block md:self-start">
                        <Tray saved={saved} size={Math.min(DIG_SIZE, cards.length)} />
                    </div>
                )}

                <div data-media style={{ '--i': 1 }} className="lv-st [grid-area:deck] md:self-center">
                    {hasCards
                        ? <DigPlay deck={deck} hintId={hintId} total={cards.length} />
                        : <DeckFallback status={status === 'loading' ? 'loading' : 'empty'} />}
                </div>
                <p className="sr-only" aria-live="polite">{announcement(deck)}</p>
            </StaggerGroup>
        </section>
    )
}
