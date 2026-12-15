import { useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import DialogShell from '../ui/DialogShell'

const ROW = 'flex min-h-12 w-full items-center justify-center gap-2 border-t border-mb-border text-title font-semibold hover:bg-mb-surface-2 disabled:cursor-not-allowed disabled:opacity-50'

// 사진이 있을 때 업로드와 삭제 중 고르는 창. 모바일에서는 하단 바텀 시트로 열림.
// 삭제는 되돌릴 수 없어 같은 시트에서 한 번 더 확인하고, 그때 초점은 안전한 '취소'에
export default function AvatarActionDialog({ removing, onUpload, onRemove, onCancel }) {
    const dialogRef = useRef(null)
    const uploadRef = useRef(null)
    const keepRef = useRef(null)
    const [confirming, setConfirming] = useState(false)

    useEffect(() => {
        if (confirming) keepRef.current?.focus()
    }, [confirming])

    return (
        <DialogShell
            ref={dialogRef}
            variant="sheet"
            sizeClass="w-[min(360px,calc(100%-32px))]"
            preventClose={removing}
            initialFocusRef={uploadRef}
            onClose={onCancel}
            aria-labelledby="avatar-action-title"
            aria-describedby={confirming ? 'avatar-action-description' : undefined}
            className="overflow-hidden"
        >
            {confirming ? (
                <>
                    <div className="px-5 py-5 text-center">
                        <h2 id="avatar-action-title" className="text-xl font-semibold">현재 사진을 삭제하시겠습니까?</h2>
                        <p id="avatar-action-description" className="mt-2 text-body text-mb-text-2">삭제한 사진은 되살릴 수 없습니다. 다시 쓰려면 새로 올려야 합니다.</p>
                    </div>
                    <button type="button" onClick={onRemove} disabled={removing} className={`${ROW} text-mb-danger`}>
                        {removing && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                        {removing ? '삭제 중' : '사진 삭제'}
                    </button>
                    <button ref={keepRef} type="button" onClick={() => setConfirming(false)} disabled={removing} className={`${ROW} font-normal text-mb-text`}>
                        취소
                    </button>
                </>
            ) : (
                <>
                    <h2 id="avatar-action-title" className="px-5 py-5 text-center text-xl font-semibold">프로필 사진 바꾸기</h2>
                    <button ref={uploadRef} type="button" onClick={onUpload} className={`${ROW} text-mb-accent-text`}>
                        사진 업로드
                    </button>
                    <button type="button" onClick={() => setConfirming(true)} className={`${ROW} text-mb-danger`}>
                        현재 사진 삭제
                    </button>
                    <button type="button" onClick={() => dialogRef.current?.close()} className={`${ROW} font-normal text-mb-text`}>
                        취소
                    </button>
                </>
            )}
        </DialogShell>
    )
}
