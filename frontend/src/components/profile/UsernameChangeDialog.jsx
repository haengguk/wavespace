import { useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import useUsernameAvailability from '../../hooks/useUsernameAvailability'
import { USERNAME_HINT, validateUsername } from '../../utils/credentialRules'
import { logError } from '../../utils/logError'
import { isRateLimited, rateLimitMessage } from '../../utils/rateLimit'
import UsernameField from '../auth/UsernameField'
import { Button } from '../ui'

// 열려 있는 동안만 마운트. 요청 중에는 Esc로 닫지 않음
export default function UsernameChangeDialog({ username, onChanged, onClose }) {
    const { updateUser } = useAuth()
    const toast = useToast()
    const dialogRef = useRef(null)
    const [draft, setDraft] = useState(username)
    const [touched, setTouched] = useState(false)
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)
    const availability = useUsernameAvailability(draft, { skip: draft === username })

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
    }, [])

    const submit = async (event) => {
        event.preventDefault()
        setTouched(true)
        const formatError = validateUsername(draft)
            || (draft === username ? '지금 쓰고 있는 사용자 이름입니다.' : '')
            || (availability.status === 'unavailable' ? availability.message : '')
        if (formatError) {
            setError(formatError)
            document.getElementById('profile-username')?.focus()
            return
        }

        setSaving(true)
        setError('')
        try {
            const response = await api.put('/api/users/me/username', { username: draft })
            onChanged(response.data)
            updateUser({ username: response.data.username })
            toast('사용자 이름을 변경했습니다')
            onClose()
        } catch (err) {
            logError('사용자 이름을 바꾸지 못했습니다.', err)
            setError(isRateLimited(err)
                ? rateLimitMessage(err, '사용자 이름 변경')
                : err.response?.data?.message || '사용자 이름을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
            document.getElementById('profile-username')?.focus()
            setSaving(false)
        }
    }

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onCancel={(event) => { if (saving) event.preventDefault() }}
            aria-labelledby="username-change-title"
            className="mb-dialog w-[min(440px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
        >
            <form onSubmit={submit} className="p-5" noValidate>
                <h2 id="username-change-title" className="text-xl font-semibold">사용자 이름 변경</h2>
                <div className="mt-4">
                    <UsernameField
                        id="profile-username"
                        label="새 사용자 이름"
                        value={draft}
                        onChange={(value) => {
                            setDraft(value)
                            setError('')
                        }}
                        onBlur={() => setTouched(true)}
                        error={error || (touched ? validateUsername(draft) : '')}
                        availability={availability}
                        hint={`변경하면 14일 동안 다시 바꿀 수 없습니다. ${USERNAME_HINT}`}
                        autoFocus
                    />
                </div>
                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="secondary" disabled={saving} onClick={() => dialogRef.current?.close()}>취소</Button>
                    <Button type="submit" loading={saving}>{saving ? '바꾸는 중' : '바꾸기'}</Button>
                </div>
            </form>
        </dialog>
    )
}
