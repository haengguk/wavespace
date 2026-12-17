import { useRef } from 'react'
import { X } from 'lucide-react'
import useMediaQuery from '../../hooks/useMediaQuery'
import ActionList from './ActionList'
import ActionPanel from './ActionPanel'
import CoverArt from './CoverArt'
import DialogShell from './DialogShell'

// '동작 더 보기' 공용 부품. 휴대폰은 하단 시트이고, anchor(누른 단추)를 넘기면 768px부터는 단추 옆 작은 판.
// 항목을 누르면 닫히므로 결과는 화면이나 토스트로 알림
export default function ActionSheet({ anchor, align, ...sheet }) {
    const wide = useMediaQuery('(min-width: 768px)')
    return anchor && wide ? <ActionPanel anchor={anchor} align={align} {...sheet} /> : <Sheet {...sheet} />
}

function Sheet({ title, sub, cover, items, footer, onClose }) {
    const sheetRef = useRef(null)

    const wrappedItems = items.map((item) => (
        item.onClick
            ? {
                ...item,
                onClick: (...args) => {
                    item.onClick(...args)
                    sheetRef.current?.closeNow()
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
                        className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <ActionList items={wrappedItems} />
                <div className="mt-3 flex flex-col items-start gap-1 empty:hidden">{footer}</div>
            </div>
        </DialogShell>
    )
}
