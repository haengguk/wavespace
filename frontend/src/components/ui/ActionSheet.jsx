import { useRef } from 'react'
import { X } from 'lucide-react'
import ActionList from './ActionList'
import CoverArt from './CoverArt'
import DialogShell from './DialogShell'

// 모바일 상세 화면 상단 ⋯ 단추로 여는 하단 액션 시트. 항목을 누른 뒤 대화상자 열기·복사 등은 시트를 닫음
export default function ActionSheet({ title, sub, cover, items, footer, onClose }) {
    const sheetRef = useRef(null)

    const wrappedItems = items.map((item) => (
        item.onClick
            ? {
                ...item,
                onClick: (...args) => {
                    item.onClick(...args)
                    if (!item.keepOpen) sheetRef.current?.closeNow()
                },
            }
            : item
    ))

    return (
        <DialogShell
            ref={sheetRef}
            variant="sheet"
            sizeClass="w-[min(440px,calc(100%-32px))]"
            onClose={onClose}
            aria-labelledby="action-sheet-title"
        >
            <div className="p-4 pt-3">
                <div className="flex items-center gap-3 pb-3">
                    {cover !== undefined && <CoverArt src={cover} alt="" size={44} className="shrink-0" />}
                    <div className="min-w-0 flex-1">
                        <h2 id="action-sheet-title" className="truncate text-lead font-semibold text-mb-text">{title}</h2>
                        {sub && <p className="truncate text-sm text-mb-text-2">{sub}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={() => sheetRef.current?.close()}
                        aria-label="닫기"
                        className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <ActionList items={wrappedItems} />
                {footer && <div className="mt-3">{footer}</div>}
            </div>
        </DialogShell>
    )
}
