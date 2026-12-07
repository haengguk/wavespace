import { useEffect, useRef, useState } from 'react'
import { Button, ErrorNotice } from '../ui'
import { logError } from '../../utils/logError'

// 열려 있는 동안만 마운트. Esc와 배경 클릭은 취소로 처리하되 요청 중에는 닫지 않음
export default function LogoutEverywhereDialog({ onConfirm, onCancel }) {
    const dialogRef = useRef(null)
    const cancelRef = useRef(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    // showModal은 첫 단추(위험한 쪽)에 초점을 주므로 열린 뒤에 취소로 옮김
    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        cancelRef.current?.focus()
    }, [])

    const handleConfirm = async () => {
        setBusy(true)
        setError('')
        try {
            await onConfirm()
        } catch (confirmError) {
            logError('모든 기기에서 로그아웃하지 못했습니다.', confirmError)
            setError(confirmError.response?.data?.message || '로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusy(false)
        }
    }

    return (
        <dialog
            ref={dialogRef}
            onClose={onCancel}
            onCancel={(event) => { if (busy) event.preventDefault() }}
            aria-labelledby="logout-all-title"
            aria-describedby="logout-all-desc"
            className="mb-dialog w-[min(440px,calc(100%-32px))] rounded-lg bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
        >
            <div className="p-5">
                <h2 id="logout-all-title" className="text-xl font-semibold">모든 기기에서 로그아웃할까요?</h2>
                <p id="logout-all-desc" className="mt-2 text-body leading-relaxed text-mb-text-2">
                    이 기기를 포함해 로그인한 모든 기기의 로그인 유지가 끊깁니다.
                    다른 기기는 이미 받은 인증이 끝나는 최대 15분 안에 로그인 화면으로 돌아갑니다.
                </p>
                <ErrorNotice className="mt-3">{error}</ErrorNotice>
                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="danger" loading={busy} onClick={handleConfirm}>
                        {busy ? '처리 중' : '모든 기기에서 로그아웃'}
                    </Button>
                    <Button ref={cancelRef} variant="secondary" disabled={busy} onClick={() => dialogRef.current?.close()}>취소</Button>
                </div>
            </div>
        </dialog>
    )
}
