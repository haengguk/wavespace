import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Search, X } from 'lucide-react'
import DialogShell from '../ui/DialogShell'
import { loadCommandPalette, loadedCommandPalette } from './paletteLoader'
import {
    PALETTE_ALL_PLACEHOLDER,
    PALETTE_BODY_CLASS,
    PALETTE_CLOSE_CLASS,
    PALETTE_DIALOG,
    PALETTE_INPUT_CLASS,
    PALETTE_INPUT_ROW_CLASS,
} from './paletteShell'

const DRAFT_STATUS_ID = 'palette-draft-status'
// 한글처럼 조합 중인 글자는 입력칸을 바꾸면 조합이 끊기므로 입력이 이만큼 멈춘 뒤에만 넘김
const COMPOSE_IDLE_MS = 700

// 팔레트 청크를 받는 동안 같은 자리에 띄우는 가벼운 입력칸. 받은 뒤 친 글자와 커서를 팔레트에 넘김
export function PaletteDraft({ ready, onHandoff, onClose }) {
    const shellRef = useRef(null)
    const inputRef = useRef(null)
    const timerRef = useRef(0)
    const composingRef = useRef(false)
    const closingRef = useRef(false)
    const [query, setQuery] = useState('')

    // 조합 중이면 입력이 멈출 때까지 대기. 조합이 끝난 직후는 다음 글자 조합이 곧바로 이어지는지 한 틱 뒤 확인
    const queueHandoff = () => {
        window.clearTimeout(timerRef.current)
        timerRef.current = window.setTimeout(() => {
            const input = inputRef.current
            if (!input || closingRef.current) return
            onHandoff({
                query: input.value,
                selectionStart: input.selectionStart,
                selectionEnd: input.selectionEnd,
                selectionDirection: input.selectionDirection,
            })
        }, composingRef.current ? COMPOSE_IDLE_MS : 0)
    }
    const handOffWhenReady = useEffectEvent(() => queueHandoff())

    useEffect(() => {
        if (ready) handOffWhenReady()
    }, [ready])
    useEffect(() => () => window.clearTimeout(timerRef.current), [])

    const requestClose = () => {
        closingRef.current = true
        window.clearTimeout(timerRef.current)
        shellRef.current?.close()
    }

    const handleChange = (event) => {
        setQuery(event.target.value)
        if (ready) queueHandoff()
    }

    const handleComposition = (composing) => {
        composingRef.current = composing
        if (ready) queueHandoff()
    }

    return (
        <DialogShell
            ref={shellRef}
            {...PALETTE_DIALOG}
            initialFocusRef={inputRef}
            onClose={onClose}
            onRequestClose={requestClose}
            aria-label="검색"
            aria-busy="true"
        >
            <div className={PALETTE_BODY_CLASS}>
                <div className={PALETTE_INPUT_ROW_CLASS}>
                    <Search className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        aria-label={`${PALETTE_ALL_PLACEHOLDER} 검색`}
                        aria-describedby={DRAFT_STATUS_ID}
                        value={query}
                        onChange={handleChange}
                        onCompositionStart={() => handleComposition(true)}
                        onCompositionEnd={() => handleComposition(false)}
                        placeholder={PALETTE_ALL_PLACEHOLDER}
                        autoComplete="off"
                        spellCheck={false}
                        className={PALETTE_INPUT_CLASS}
                    />
                    {/* 팔레트와 같은 이름 규칙. 좁은 화면은 보이는 '취소', 넓은 화면은 숨은 글자 */}
                    <button type="button" onClick={requestClose} className={PALETTE_CLOSE_CLASS}>
                        <span className="md:hidden">취소</span>
                        <span className="sr-only max-md:hidden">검색 닫기</span>
                        <X className="hidden h-5 w-5 md:block" aria-hidden="true" />
                    </button>
                </div>
                <p id={DRAFT_STATUS_ID} className="border-t border-mb-border px-4 py-8 text-center text-mb-text-2">
                    검색을 준비하고 있습니다.
                </p>
            </div>
        </DialogShell>
    )
}

// 받아 둔 팔레트는 바로 열고, 아니면 대체 입력칸을 먼저 띄워 받는 동안 친 글자가 사라지지 않게 함
export default function LazyCommandPalette({ onClose }) {
    const [Palette, setPalette] = useState(loadedCommandPalette)
    const [drafting, setDrafting] = useState(() => !loadedCommandPalette())
    const [seed, setSeed] = useState(null)
    const [loadError, setLoadError] = useState(null)
    const [opener] = useState(() => document.activeElement)
    const draftedRef = useRef(drafting)

    useEffect(() => {
        if (Palette) return undefined
        let active = true
        loadCommandPalette().then(
            (component) => { if (active) setPalette(() => component) },
            (error) => { if (active) setLoadError(error) },
        )
        return () => { active = false }
    }, [Palette])

    // 창은 열리는 순간의 초점을 기억했다가 닫힐 때 되돌림. 대체 입력칸을 걷으면 초점이 본문으로 빠지므로 팔레트 창이 열리기 전에 원래 자리로
    useLayoutEffect(() => {
        if (drafting || !draftedRef.current) return
        draftedRef.current = false
        opener?.focus({ preventScroll: true })
    }, [drafting, opener])

    // 청크 실패는 지연 로딩과 같이 오류 경계로. 배포 직후 구버전 청크면 경계가 한 번 새로고침
    if (loadError) throw loadError
    if (!drafting) return <Palette seed={seed} onClose={onClose} />

    // 대체 입력칸을 걷고 팔레트 창을 여는 일을 한 작업 안에서 끝내 빈 화면이 한 번도 그려지지 않음
    const handOff = (next) => flushSync(() => {
        setSeed(next)
        setDrafting(false)
    })
    return <PaletteDraft ready={Boolean(Palette)} onHandoff={handOff} onClose={onClose} />
}
