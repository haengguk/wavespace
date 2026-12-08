import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Flag } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { Button, ErrorNotice, FIELD_CLASS } from '../ui'
import { logError } from '../../utils/logError'
import UnsavedDialog from './UnsavedDialog'

const REASONS = [
    { value: 'COPYRIGHT', label: '저작권 침해 (가사 전문, 타인의 사진 등)' },
    { value: 'PRIVACY', label: '개인정보 노출·명예훼손' },
    { value: 'ABUSE', label: '욕설·혐오·괴롭힘' },
    { value: 'SPAM', label: '광고·도배' },
    { value: 'OTHER', label: '기타' },
]
const MAX_DETAILS = 1000

// targetType: REVIEW | POST | POST_COMMENT. 로그인하지 않으면 신고 API를 쓸 수 없으므로 그리지 않는다.
export default function ReportButton({ targetType, targetId, label = '신고' }) {
    const { user } = useAuth()
    const dialogRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const [reason, setReason] = useState('')
    const [details, setDetails] = useState('')
    const [error, setError] = useState('')
    const [status, setStatus] = useState('idle')
    const [confirming, setConfirming] = useState(false)
    const titleId = useId()
    const detailsId = useId()

    if (!user) return null

    const open = () => {
        setReason('')
        setDetails('')
        setError('')
        setStatus('idle')
        dialogRef.current?.showModal()
    }
    const close = () => dialogRef.current?.close()
    // 사유를 고르거나 내용을 쓴 뒤에는 닫기 전 확인. 접수 중에는 닫지 않음
    const edited = status === 'idle' && (reason !== '' || details.trim() !== '')
    const askClose = () => {
        if (status === 'loading') return
        if (edited) setConfirming(true)
        else close()
    }

    const submit = async (event) => {
        event.preventDefault()
        if (!reason) {
            setError('신고 사유를 선택해 주세요.')
            return
        }
        setStatus('loading')
        setError('')
        try {
            await api.post('/api/reports', { targetType, targetId, reason, details: details.trim() || null })
            setStatus('done')
        } catch (reportError) {
            logError('Report failed', reportError)
            setError(reportError.response?.data?.message || '신고를 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setStatus('idle')
        }
    }

    return (
        <>
            <Button variant="ghost" size="sm" onClick={open} aria-haspopup="dialog">
                <Flag className="h-4 w-4" aria-hidden="true" />
                {label}
            </Button>
            <dialog
                ref={dialogRef}
                aria-labelledby={titleId}
                onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
                onClick={(event) => {
                    if (event.target === dialogRef.current && pressedBackdrop.current) {
                        if (status === 'done') close()
                        else askClose()
                    }
                }}
                onCancel={(event) => {
                    if (status !== 'loading' && !edited) return
                    event.preventDefault()
                    askClose()
                }}
                className="mb-dialog w-[min(520px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
            >
                {status === 'done' ? (
                    <div className="p-5">
                        <h2 id={titleId} className="text-xl font-semibold">신고가 접수되었습니다</h2>
                        <p className="mt-2 text-body text-mb-text-2">
                            확인 후 운영 기준에 따라 처리합니다. 처리 결과를 개별로 안내하지 않을 수 있습니다.
                        </p>
                        <div className="mt-4 flex justify-end">
                            <Button onClick={close} autoFocus>닫기</Button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={submit} className="p-5">
                        <h2 id={titleId} className="text-xl font-semibold">콘텐츠 신고</h2>
                        <fieldset className="mt-4">
                            <legend className="text-title font-semibold">신고 사유</legend>
                            <div className="mt-2 grid gap-1">
                                {REASONS.map((item) => (
                                    <label key={item.value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded px-1 text-body">
                                        <input
                                            type="radio"
                                            name="report-reason"
                                            value={item.value}
                                            checked={reason === item.value}
                                            onChange={() => setReason(item.value)}
                                        />
                                        {item.label}
                                    </label>
                                ))}
                            </div>
                        </fieldset>

                        <label htmlFor={detailsId} className="mt-4 block text-title font-semibold">상세 내용 (선택)</label>
                        <textarea
                            id={detailsId}
                            value={details}
                            onChange={(event) => setDetails(event.target.value)}
                            maxLength={MAX_DETAILS}
                            className={`mt-2 h-28 ${FIELD_CLASS} py-2 leading-relaxed`}
                        />
                        <ErrorNotice className="mt-1">{error}</ErrorNotice>

                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="secondary" onClick={askClose} disabled={status === 'loading'}>취소</Button>
                            <Button type="submit" loading={status === 'loading'}>신고하기</Button>
                        </div>
                    </form>
                )}
            </dialog>
            {/* 신고 창 밖 형제로 두어 확인 창의 close·cancel 이벤트가 신고 창으로 전파되지 않게 함 */}
            {confirming && (
                <UnsavedDialog
                    title="신고를 그만두시겠습니까?"
                    description="지금 닫으면 고른 사유와 입력한 내용이 사라집니다."
                    leaveLabel="버리고 닫기"
                    stayLabel="계속 쓰기"
                    onStay={() => setConfirming(false)}
                    onLeave={() => {
                        // 확인 창을 먼저 걷어 내야 신고 창이 닫힐 때 브라우저가 초점을 신고 단추로 돌려줌
                        flushSync(() => setConfirming(false))
                        close()
                    }}
                />
            )}
        </>
    )
}
