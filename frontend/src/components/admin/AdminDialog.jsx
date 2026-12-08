import { useEffect, useId, useRef } from 'react'
import { Button, ErrorNotice } from '../ui'

// 회원 조치 확인 대화상자 틀. ReportActionDialog와 같은 구조(열려 있는 동안만 마운트, showModal의 초점 가두기·복원)
// 첫 초점은 입력칸이 있으면 그 칸(initialFocusRef), 없으면 취소. 요청 중에는 Esc·취소로 닫지 않음
export default function AdminDialog({
    title,
    description,
    confirmLabel,
    busyLabel = '처리 중',
    danger = false,
    busy,
    error,
    onConfirm,
    onCancel,
    initialFocusRef,
    children,
}) {
    const dialogRef = useRef(null)
    const cancelRef = useRef(null)
    const titleId = useId()
    const descId = useId()

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        ;(initialFocusRef?.current ?? cancelRef.current)?.focus()
    }, [initialFocusRef])

    return (
        <dialog
            ref={dialogRef}
            onClose={onCancel}
            onCancel={(event) => { if (busy) event.preventDefault() }}
            aria-labelledby={titleId}
            aria-describedby={descId}
            className="mb-dialog w-[min(480px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
        >
            <form
                className="p-5"
                onSubmit={(event) => {
                    event.preventDefault()
                    if (!busy) onConfirm()
                }}
            >
                <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
                <p id={descId} className="mt-2 text-body leading-relaxed text-mb-text-2">{description}</p>
                {children}
                <ErrorNotice className="mt-3">{error}</ErrorNotice>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>
                        {busy ? busyLabel : confirmLabel}
                    </Button>
                    <Button ref={cancelRef} variant="secondary" disabled={busy} onClick={() => dialogRef.current?.close()}>취소</Button>
                </div>
            </form>
        </dialog>
    )
}
