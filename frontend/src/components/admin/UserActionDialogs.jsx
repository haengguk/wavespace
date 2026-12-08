import { useId, useRef, useState } from 'react'
import { liftSuspension, removeUserAvatar, revokeUserSessions, suspendUser } from '../../api/admin'
import { FIELD_CLASS } from '../ui'
import { logError } from '../../utils/logError'
import AdminDialog from './AdminDialog'
import SuspensionFields, { MAX_REASON } from './SuspensionFields'
import { SUSPEND_OPTIONS, suspendDays } from './reportLabels'
import { suspensionUntilText } from './userLabels'

// 회원 상세의 정지는 '안 함' 없이 기간만
const PERIOD_OPTIONS = SUSPEND_OPTIONS.filter((option) => option.value !== 'none')

const failMessage = (error, fallback) => error.response?.data?.message || fallback

// 요청 하나를 보내는 동안의 busy·error. 실패하면 대화상자를 연 채 문구만 보임
function useDialogRequest(logLabel) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const run = async (request, onDone) => {
        setBusy(true)
        setError('')
        try {
            const result = await request()
            onDone(result)
        } catch (requestError) {
            logError(logLabel, requestError)
            setError(failMessage(requestError, '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
            setBusy(false)
        }
    }
    return { busy, error, run }
}

export function SuspendDialog({ user, onDone, onCancel }) {
    const reasonId = useId()
    const [period, setPeriod] = useState('7')
    const [reason, setReason] = useState('')
    const [reasonError, setReasonError] = useState('')
    const request = useDialogRequest('Failed to suspend user')

    const confirm = () => {
        if (!reason.trim()) {
            setReasonError('정지 사유를 입력해 주세요.')
            document.getElementById(reasonId)?.focus()
            return
        }
        setReasonError('')
        request.run(
            () => suspendUser(user.id, { days: suspendDays(period), reason: reason.trim() }),
            (result) => onDone(result),
        )
    }

    return (
        <AdminDialog
            title={`${user.username} 님을 정지하시겠습니까?`}
            description="정지 기간에는 로그인할 수 없고, 지금 열려 있는 화면도 바로 로그인이 풀립니다. 이미 쓴 글은 그대로 남고, 정지는 언제든 해제할 수 있습니다."
            confirmLabel="정지하기"
            busyLabel="정지하는 중"
            danger
            busy={request.busy}
            error={request.error}
            onConfirm={confirm}
            onCancel={onCancel}
        >
            <SuspensionFields
                legend="정지 기간"
                options={PERIOD_OPTIONS}
                value={period}
                onChange={setPeriod}
                reason={reason}
                onReasonChange={setReason}
                reasonError={reasonError}
                reasonId={reasonId}
                disabled={request.busy}
                className="mt-4"
            />
        </AdminDialog>
    )
}

export function LiftSuspensionDialog({ user, onDone, onCancel }) {
    const request = useDialogRequest('Failed to lift suspension')
    const until = suspensionUntilText(user.suspendedUntil)
    return (
        <AdminDialog
            title="정지를 해제하시겠습니까?"
            description={`${until} 정지를 지금 끝냅니다. 바로 다시 로그인할 수 있습니다.`}
            confirmLabel="정지 해제"
            busyLabel="해제하는 중"
            busy={request.busy}
            error={request.error}
            onConfirm={() => request.run(() => liftSuspension(user.id), () => onDone())}
            onCancel={onCancel}
        />
    )
}

export function RevokeSessionsDialog({ user, activeSessions, onDone, onCancel }) {
    const noteId = useId()
    const noteRef = useRef(null)
    const [note, setNote] = useState('')
    const request = useDialogRequest('Failed to revoke sessions')
    return (
        <AdminDialog
            title="모든 기기에서 로그아웃하시겠습니까?"
            description={activeSessions > 0
                ? `${user.username} 님이 로그인한 기기 ${activeSessions}대에서 로그인 유지가 끊깁니다. 지금 열려 있는 화면은 최대 15분 뒤에 로그아웃됩니다.`
                : '로그인 유지 중인 기기는 없습니다. 지금 열려 있는 화면은 최대 15분 뒤에 로그아웃됩니다.'}
            confirmLabel="로그아웃"
            busyLabel="로그아웃하는 중"
            busy={request.busy}
            error={request.error}
            onConfirm={() => request.run(() => revokeUserSessions(user.id, note.trim()), () => onDone())}
            onCancel={onCancel}
            initialFocusRef={noteRef}
        >
            <label htmlFor={noteId} className="mt-4 block text-title font-semibold text-mb-text">
                메모 <span className="text-sm font-normal text-mb-text-2">(선택, 관리 기록에만 남음)</span>
            </label>
            <textarea
                ref={noteRef}
                id={noteId}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={MAX_REASON}
                rows={2}
                disabled={request.busy}
                className={`mt-2 ${FIELD_CLASS} py-2 leading-relaxed`}
            />
        </AdminDialog>
    )
}

// 부적절한 사진만 지우고 계정은 그대로. 사유는 관리 기록에만 남고 회원에게는 보이지 않음
export function RemoveAvatarDialog({ user, onDone, onCancel }) {
    const reasonId = useId()
    const reasonRef = useRef(null)
    const [reason, setReason] = useState('')
    const [reasonError, setReasonError] = useState('')
    const request = useDialogRequest('Failed to remove user avatar')

    const confirm = () => {
        if (!reason.trim()) {
            setReasonError('삭제 사유를 입력해 주세요.')
            reasonRef.current?.focus()
            return
        }
        setReasonError('')
        request.run(() => removeUserAvatar(user.id, reason.trim()), () => onDone())
    }

    return (
        <AdminDialog
            title="프로필 사진을 지우시겠습니까?"
            description={`${user.username} 님의 사진을 지우고 기본 얼굴로 돌립니다. 지운 사진은 되돌릴 수 없고, 회원은 새 사진을 다시 올릴 수 있습니다.`}
            confirmLabel="사진 삭제"
            busyLabel="지우는 중"
            danger
            busy={request.busy}
            error={request.error}
            onConfirm={confirm}
            onCancel={onCancel}
            initialFocusRef={reasonRef}
        >
            <label htmlFor={reasonId} className="mt-4 block text-title font-semibold text-mb-text">
                삭제 사유 <span className="text-sm font-normal text-mb-text-2">(관리 기록에만 남음)</span>
            </label>
            <textarea
                ref={reasonRef}
                id={reasonId}
                value={reason}
                onChange={(event) => {
                    setReason(event.target.value)
                    setReasonError('')
                }}
                maxLength={MAX_REASON}
                rows={2}
                disabled={request.busy}
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? `${reasonId}-error` : undefined}
                className={`mt-2 ${FIELD_CLASS} py-2 leading-relaxed`}
            />
            {reasonError && <p id={`${reasonId}-error`} className="mt-1 text-sm text-mb-danger">{reasonError}</p>}
        </AdminDialog>
    )
}
