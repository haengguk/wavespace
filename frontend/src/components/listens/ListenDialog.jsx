import { useEffect, useRef, useState } from 'react'
import { createListen, updateListen } from '../../api/listens'
import { logError } from '../../utils/logError'
import { todayIso, validateListenDate } from '../../utils/listenDate'
import { Button, DialogShell, ErrorNotice, SubmitButton } from '../ui'
import ListenFields from './ListenFields'

// 저장됨 표시를 잠깐 보여 준 뒤 닫음
const DONE_HOLD_MS = 500

// 들은 기록을 새로 남기거나 기존 기록의 날짜·다시 들음을 바꿈. 모바일에서는 하단 바텀 시트로 열림
export default function ListenDialog({ type, itunesId, targetTitle, listen = null, defaultRelisten = false, onSaved, onClose }) {
    const editing = Boolean(listen)
    const dialogRef = useRef(null)
    const holdTimerRef = useRef(null)
    const [date, setDate] = useState(listen?.listenedOn || todayIso())
    const [relisten, setRelisten] = useState(editing ? Boolean(listen.relisten) : defaultRelisten)
    const [status, setStatus] = useState('idle')
    const [error, setError] = useState('')
    const submitting = status !== 'idle'

    useEffect(() => () => clearTimeout(holdTimerRef.current), [])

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
        holdTimerRef.current = setTimeout(() => dialogRef.current?.close(), DONE_HOLD_MS)
    }

    return (
        <DialogShell
            ref={dialogRef}
            variant="sheet"
            preventClose={status === 'loading'}
            onClose={onClose}
            aria-labelledby="listen-dialog-title"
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
                    <Button variant="secondary" disabled={submitting} onClick={() => dialogRef.current?.close()}>취소</Button>
                    <SubmitButton status={status} label="저장" loadingLabel="저장 중" doneLabel="저장됨" />
                </div>
            </form>
        </DialogShell>
    )
}
