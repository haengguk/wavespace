import { useEffect, useId, useRef, useState } from 'react'
import { handleReportGroup } from '../../api/admin'
import { Button, ErrorNotice } from '../ui'
import { logError } from '../../utils/logError'
import { suspendDays, suspendLabel, targetNoun, withObjectParticle } from './reportLabels'

// 열려 있는 동안만 마운트. Esc와 바깥 닫기는 취소로 처리하되 요청 중에는 닫지 않음
export default function ReportActionDialog({ group, action, note, suspend, reason, onDone, onCancel }) {
    const dialogRef = useRef(null)
    const cancelRef = useRef(null)
    const titleId = useId()
    const descId = useId()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const hide = action === 'HIDE'
    const noun = targetNoun(group.targetType)
    const author = group.target.author?.username
    const suspending = suspend !== 'none'
    const trimmedNote = note.trim()

    // showModal은 첫 단추(실행 쪽)에 초점을 주므로 열린 뒤 취소로 옮김
    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        cancelRef.current?.focus()
    }, [])

    const confirm = async () => {
        setBusy(true)
        setError('')
        try {
            const result = await handleReportGroup({
                targetType: group.targetType,
                targetId: group.targetId,
                action,
                note: trimmedNote || null,
                suspend: suspending ? { days: suspendDays(suspend), reason: reason.trim() } : null,
            })
            onDone(result)
        } catch (actionError) {
            logError('Failed to handle reports', actionError)
            setError(actionError.response?.data?.message || '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusy(false)
        }
    }

    const title = hide ? `이 ${withObjectParticle(noun)} 숨기시겠습니까?` : `신고 ${group.reportCount}건을 기각하시겠습니까?`

    return (
        <dialog
            ref={dialogRef}
            onClose={onCancel}
            onCancel={(event) => { if (busy) event.preventDefault() }}
            aria-labelledby={titleId}
            aria-describedby={descId}
            className="mb-dialog w-[min(480px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
        >
            <div className="p-5">
                <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
                <div id={descId} className="mt-2 text-body leading-relaxed text-mb-text-2">
                    <p>
                        {hide
                            ? '작성자가 삭제한 것처럼 화면에서 사라지고 평점·댓글 수도 다시 계산됩니다. 되돌릴 수 없습니다.'
                            : '콘텐츠는 그대로 두고 신고만 처리됨으로 옮깁니다.'}
                    </p>
                    <ul className="mt-3 space-y-1 rounded-lg bg-mb-surface-2 px-3 py-2.5 text-sm">
                        <li>
                            <span className="text-mb-text-2">처리할 신고 </span>
                            <span className="font-semibold text-mb-text">{group.reportCount}건</span>
                        </li>
                        {suspending && (
                            <li>
                                <span className="text-mb-text-2">작성자 정지 </span>
                                <span className="font-semibold text-mb-text">{author} · {suspendLabel(suspend)}</span>
                                <span className="block break-words text-mb-text">사유: {reason.trim()}</span>
                            </li>
                        )}
                        {trimmedNote && (
                            <li className="break-words">
                                <span className="text-mb-text-2">메모 </span>
                                <span className="text-mb-text">{trimmedNote}</span>
                            </li>
                        )}
                    </ul>
                </div>
                <ErrorNotice className="mt-3">{error}</ErrorNotice>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <Button variant={hide ? 'danger' : 'primary'} loading={busy} onClick={confirm}>
                        {busy ? '처리 중' : hide ? '숨기기' : '기각'}
                    </Button>
                    <Button ref={cancelRef} variant="secondary" disabled={busy} onClick={() => dialogRef.current?.close()}>취소</Button>
                </div>
            </div>
        </dialog>
    )
}
