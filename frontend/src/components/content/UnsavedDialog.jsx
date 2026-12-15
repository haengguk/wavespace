import { useRef } from 'react'
// ui 묶음(index)을 거치면 ui/ReviewDialog가 이 파일을 가져올 때 순환 참조가 생겨 직접 가져옴
import Button from '../ui/Button'
import DialogShell from '../ui/DialogShell'

// pending 이 있을 때만 마운트. Esc와 배경 클릭은 편집을 계속하는 쪽으로 처리
export default function UnsavedDialog({
    onStay,
    onLeave,
    title = '저장하지 않고 나가시겠습니까?',
    description = '고친 내용이 저장되지 않았습니다. 지금 나가면 이 변경은 사라집니다.',
    leaveLabel = '저장하지 않고 나가기',
    stayLabel = '계속 편집',
}) {
    const dialogRef = useRef(null)
    const stayRef = useRef(null)

    return (
        <DialogShell
            ref={dialogRef}
            variant="sheet"
            animateClose={false}
            initialFocusRef={stayRef}
            onClose={onStay}
            aria-labelledby="unsaved-title"
            aria-describedby="unsaved-desc"
        >
            <div className="p-5">
                <h2 id="unsaved-title" className="text-xl font-semibold">{title}</h2>
                <p id="unsaved-desc" className="mt-2 text-body text-mb-text-2">
                    {description}
                </p>
                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="danger" onClick={onLeave}>{leaveLabel}</Button>
                    <Button ref={stayRef} onClick={() => dialogRef.current?.close()}>{stayLabel}</Button>
                </div>
            </div>
        </DialogShell>
    )
}
