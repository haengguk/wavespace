import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

// 저장한 선택이 없으면 넓은 화면에서만 펼침. 휴대폰은 목록 처리가 먼저
function initialOpen(storageKey) {
    try {
        const saved = localStorage.getItem(storageKey)
        if (saved) return saved === 'open'
    } catch {
        // 저장소를 못 쓰면 화면 폭으로만 판단
    }
    return window.matchMedia?.('(min-width: 768px)')?.matches ?? true
}

function saveOpen(storageKey, open) {
    try {
        localStorage.setItem(storageKey, open ? 'open' : 'closed')
    } catch {
        // 저장하지 못해도 이번 방문에서는 고른 상태 유지
    }
}

// 목록 탭 위 접히는 요약. 처음 펼칠 때 children을 그리고(불러오기 시작), 접어도 남겨 다시 펼칠 때 비지 않게 함.
// actions는 펼쳤을 때만 제목 옆에 보임(기간 고르기 등)
export default function SummaryPanel({ storageKey, title = '요약', actions, className = '', children }) {
    const headingId = useId()
    const panelId = useId()
    const [open, setOpen] = useState(() => initialOpen(storageKey))
    const [opened, setOpened] = useState(open)
    if (open && !opened) setOpened(true)

    const toggle = () => {
        setOpen(!open)
        saveOpen(storageKey, !open)
    }

    return (
        <section aria-labelledby={headingId} className={className}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 id={headingId} className="text-lead font-semibold text-mb-text">
                    <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={toggle}
                        className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 transition-colors hover:bg-mb-surface-2"
                    >
                        {title}
                        <ChevronDown
                            className="mb-chevron-flip h-5 w-5 text-mb-text-2"
                            data-flipped={open ? '' : undefined}
                            aria-hidden="true"
                        />
                    </button>
                </h2>
                {open && actions}
            </div>
            <div id={panelId} className="mb-reveal" data-open={open || undefined} inert={!open}>
                <div className="min-h-0 overflow-hidden">
                    <div className="pt-3">{opened && children}</div>
                </div>
            </div>
        </section>
    )
}
