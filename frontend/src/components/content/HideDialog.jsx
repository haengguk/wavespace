import { useId, useRef, useState } from 'react'
import { hideContent } from '../../api/admin'
import { useToast } from '../../context/toastState'
import { withObjectParticle } from '../../utils/korean'
import { logError } from '../../utils/logError'
import { Button, DialogShell, ErrorNotice, FIELD_CLASS } from '../ui'

const MAX_NOTE = 500

// 관리자가 남의 글을 바로 숨기는 확인 창. 열 때마다 새로 마운트.
// 되돌릴 수 없어 바깥을 눌러서는 닫히지 않고 처음 초점은 취소.
// noun은 문장 속 대상 이름('게시글', '댓글'). onHidden은 창이 닫힌 뒤 목록에서 빼거나 화면을 옮기는 일
export default function HideDialog({ targetType, targetId, noun, onHidden, onClose }) {
    const dialogRef = useRef(null)
    const cancelRef = useRef(null)
    const hiddenRef = useRef(false)
    const toast = useToast()
    const [note, setNote] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const titleId = useId()
    const descId = useId()
    const noteId = useId()
    const object = withObjectParticle(noun)

    const hide = async (event) => {
        event.preventDefault()
        setBusy(true)
        setError('')
        try {
            await hideContent({ targetType, targetId, note: note.trim() || null })
            hiddenRef.current = true
            dialogRef.current?.closeNow()
        } catch (hideError) {
            logError('Hide failed', hideError)
            setError(hideError.response?.data?.message || `${object} 숨기지 못했습니다. 잠시 후 다시 시도해 주세요.`)
            setBusy(false)
        }
    }

    const handleClosed = () => {
        onClose()
        if (!hiddenRef.current) return
        toast(`${object} 숨겼습니다.`)
        onHidden()
    }

    return (
        <DialogShell
            ref={dialogRef}
            variant="sheet"
            sizeClass="w-[min(480px,calc(100%-32px))]"
            preventClose={busy}
            closeOnBackdrop={false}
            initialFocusRef={cancelRef}
            onClose={handleClosed}
            aria-labelledby={titleId}
            aria-describedby={descId}
        >
            <form onSubmit={hide} className="p-5">
                <h2 id={titleId} className="text-xl font-semibold">이 {object} 숨기시겠습니까?</h2>
                <p id={descId} className="mt-2 text-body leading-relaxed text-mb-text-2">
                    작성자가 삭제한 것처럼 사라지며 되돌릴 수 없습니다.
                </p>
                <label htmlFor={noteId} className="mt-4 block text-title font-semibold">
                    메모 <span className="text-sm font-normal text-mb-text-2">(선택, 관리 기록에만 남음)</span>
                </label>
                <textarea
                    id={noteId}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={MAX_NOTE}
                    rows={2}
                    className={`mt-2 ${FIELD_CLASS} py-2 leading-relaxed`}
                />
                <ErrorNotice className="mt-3">{error}</ErrorNotice>
                <div className="mt-4 flex justify-end gap-2">
                    <Button ref={cancelRef} variant="secondary" disabled={busy} onClick={() => dialogRef.current?.close()}>취소</Button>
                    <Button type="submit" variant="danger" loading={busy}>{busy ? '처리 중' : '숨기기'}</Button>
                </div>
            </form>
        </DialogShell>
    )
}
