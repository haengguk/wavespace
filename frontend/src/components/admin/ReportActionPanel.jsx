import { useId, useState } from 'react'
import { Button, FIELD_CLASS } from '../ui'
import ReportActionDialog from './ReportActionDialog'
import SuspensionFields, { MAX_REASON } from './SuspensionFields'
import { SUSPEND_OPTIONS } from './reportLabels'

// 펼친 접수 행의 처리 도구. 실행은 확인 대화상자를 거침
export default function ReportActionPanel({ group, onHandled }) {
    const noteId = useId()
    const reasonId = useId()
    const [note, setNote] = useState('')
    const [suspend, setSuspend] = useState('none')
    const [reason, setReason] = useState('')
    const [reasonError, setReasonError] = useState('')
    const [pendingAction, setPendingAction] = useState(null)
    const { target } = group
    const canSuspend = Boolean(target.author)
    const suspending = suspend !== 'none'

    const request = (action) => {
        if (suspending && !reason.trim()) {
            setReasonError('정지 사유를 입력해 주세요.')
            document.getElementById(reasonId)?.focus()
            return
        }
        setReasonError('')
        setPendingAction(action)
    }

    return (
        <section aria-label="처리" className="mt-6 border-t border-mb-border pt-5">
            <label htmlFor={noteId} className="block text-title font-semibold text-mb-text">
                처리 메모 <span className="text-sm font-normal text-mb-text-2">(선택, 처리됨 탭에 남음)</span>
            </label>
            <textarea
                id={noteId}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={MAX_REASON}
                rows={2}
                className={`mt-2 ${FIELD_CLASS} py-2 leading-relaxed`}
            />

            <SuspensionFields
                legend="작성자 정지"
                note={canSuspend ? undefined : '작성자를 찾을 수 없어 정지할 수 없습니다.'}
                options={SUSPEND_OPTIONS}
                value={suspend}
                onChange={setSuspend}
                reason={reason}
                onReasonChange={setReason}
                reasonError={reasonError}
                reasonId={reasonId}
                reasonHint="작성자에게는 보이지 않음"
                disabled={!canSuspend}
                className="mt-4"
            />

            {target.deleted && (
                <p className="mt-4 text-sm text-mb-text-2">이미 삭제된 콘텐츠라 기각만 할 수 있습니다.</p>
            )}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => request('DISMISS')}>기각</Button>
                <Button variant="danger" disabled={target.deleted} onClick={() => request('HIDE')}>숨기기</Button>
            </div>

            {pendingAction && (
                <ReportActionDialog
                    group={group}
                    action={pendingAction}
                    note={note}
                    suspend={canSuspend ? suspend : 'none'}
                    reason={reason}
                    onDone={(result) => {
                        setPendingAction(null)
                        onHandled(pendingAction, result)
                    }}
                    onCancel={() => setPendingAction(null)}
                />
            )}
        </section>
    )
}
