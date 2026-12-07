import { useEffect, useRef, useState } from 'react'
import { createListen, updateListen } from '../../api/listens'
import { logError } from '../../utils/logError'
import { todayIso, validateListenDate } from '../../utils/listenDate'
import { Button, ErrorNotice, SubmitButton } from '../ui'
import ListenFields from './ListenFields'

const CLOSE_MS = 150
// 저장됨 표시를 잠깐 보여 준 뒤 닫음
const DONE_HOLD_MS = 500

// 들은 날 기록 대화상자. listen이 있으면 그 기록의 날짜·다시 들음을 고치는 수정 모드. 열 때마다 새로 마운트.
// 저장되면 onSaved(응답)를 부르고, 토스트는 닫힌 뒤 부모가 띄움.
export default function ListenDialog({ type, itunesId, targetTitle, listen = null, defaultRelisten = false, onSaved, onClose }) {
    const editing = Boolean(listen)
    const dialogRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const closeTimerRef = useRef(null)
    const holdTimerRef = useRef(null)
    const [closing, setClosing] = useState(false)
    const [date, setDate] = useState(() => listen?.listenedOn || todayIso())
    const [relisten, setRelisten] = useState(listen ? listen.relisten : defaultRelisten)
    const [error, setError] = useState('')
    const [status, setStatus] = useState('idle')
    const submitting = status !== 'idle'

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        return () => {
            clearTimeout(closeTimerRef.current)
            clearTimeout(holdTimerRef.current)
        }
    }, [])

    // 닫힘 전환이 끝난 뒤 실제로 닫음. 움직임을 줄이는 설정이면 바로 닫음
    const requestClose = () => {
        const dialog = dialogRef.current
        if (!dialog || closeTimerRef.current) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialog.close()
            return
        }
        setClosing(true)
        closeTimerRef.current = setTimeout(() => dialog.close(), CLOSE_MS)
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        const invalid = validateListenDate(date)
        if (invalid) {
            setError(invalid)
            return
        }
        setStatus('loading')
        setError('')
        try {
            const result = editing
                ? await updateListen(listen.id, { listenedOn: date, relisten })
                : await createListen({ type, itunesId, listenedOn: date, relisten })
            onSaved?.(result)
        } catch (failure) {
            logError('들은 기록을 저장하지 못했습니다.', failure)
            setError(failure.response?.data?.message || '들은 기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setStatus('idle')
            return
        }
        setStatus('done')
        holdTimerRef.current = setTimeout(requestClose, DONE_HOLD_MS)
    }

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
            onClick={(event) => {
                if (event.target === dialogRef.current && pressedBackdrop.current && !submitting) requestClose()
            }}
            onCancel={(event) => {
                event.preventDefault()
                if (!submitting) requestClose()
            }}
            aria-labelledby="listen-dialog-title"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} w-[min(440px,calc(100%-32px))] rounded-lg bg-mb-surface p-0 text-mb-text backdrop:bg-black/40`}
        >
            <form onSubmit={handleSubmit} noValidate className="p-5">
                <h2 id="listen-dialog-title" className="text-xl font-semibold">{editing ? '들은 날 바꾸기' : '들은 날 기록'}</h2>
                <p className="mt-1 truncate text-sm text-mb-text-2">{targetTitle}</p>

                <div className="mt-4">
                    <ListenFields
                        idPrefix="listen"
                        date={date}
                        onDateChange={setDate}
                        relisten={relisten}
                        onRelistenChange={setRelisten}
                        disabled={submitting}
                    />
                </div>

                <ErrorNotice className="mt-2">{error}</ErrorNotice>

                <div className="mt-4 flex justify-end gap-2">
                    <Button variant="secondary" disabled={submitting} onClick={requestClose}>취소</Button>
                    <SubmitButton status={status} label="저장" loadingLabel="저장 중" doneLabel="저장됨" />
                </div>
            </form>
        </dialog>
    )
}
