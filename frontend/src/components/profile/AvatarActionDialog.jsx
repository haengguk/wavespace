import { useEffect, useRef } from 'react'
import { LoaderCircle } from 'lucide-react'

const ROW = 'flex min-h-12 w-full items-center justify-center gap-2 border-t border-mb-border text-title font-semibold hover:bg-mb-surface-2 disabled:cursor-not-allowed disabled:opacity-50'

// 사진이 있을 때 업로드와 삭제 중 고르는 창. 위에서 아래로 한 줄씩 누르는 목록형
export default function AvatarActionDialog({ removing, onUpload, onRemove, onCancel }) {
    const dialogRef = useRef(null)
    const uploadRef = useRef(null)

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        uploadRef.current?.focus()
    }, [])

    return (
        <dialog
            ref={dialogRef}
            onClose={onCancel}
            onCancel={(event) => { if (removing) event.preventDefault() }}
            aria-labelledby="avatar-action-title"
            className="mb-dialog w-[min(360px,calc(100%-32px))] overflow-hidden rounded-lg bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
        >
            <h2 id="avatar-action-title" className="px-5 py-5 text-center text-xl font-semibold">프로필 사진 바꾸기</h2>
            <button ref={uploadRef} type="button" onClick={onUpload} disabled={removing} className={`${ROW} text-mb-accent-text`}>
                사진 업로드
            </button>
            <button type="button" onClick={onRemove} disabled={removing} className={`${ROW} text-mb-danger`}>
                {removing && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {removing ? '삭제 중' : '현재 사진 삭제'}
            </button>
            <button type="button" onClick={() => dialogRef.current?.close()} disabled={removing} className={`${ROW} font-normal text-mb-text`}>
                취소
            </button>
        </dialog>
    )
}
