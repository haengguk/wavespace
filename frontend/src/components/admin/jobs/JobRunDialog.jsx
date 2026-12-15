import { useState } from 'react'
import { startJobRun } from '../../../api/admin'
import { JOB_LABELS } from '../../../utils/adminStats'
import { logError } from '../../../utils/logError'
import AdminDialog from '../AdminDialog'
import { withObjectParticle } from '../reportLabels'
import { MANUAL_RUN_NOTES } from '../jobLabels'

// 막힌 이유(409)는 서버 문장을 그대로. 그사이 다른 실행이 시작된 경우라 목록도 새로 받음
export default function JobRunDialog({ job, onCancel, onStarted, onBlocked }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const name = JOB_LABELS[job.job] ?? job.label

    const confirm = () => {
        setBusy(true)
        setError('')
        startJobRun(job.job)
            .then(() => onStarted(job))
            .catch((requestError) => {
                logError('Failed to start job run', requestError)
                const message = requestError.response?.data?.message
                setError(message || '실행하지 못했습니다. 잠시 후 다시 시도해 주세요.')
                if (requestError.response?.status === 409) onBlocked()
                setBusy(false)
            })
    }

    return (
        <AdminDialog
            title={`${withObjectParticle(name)} 지금 실행하시겠습니까?`}
            description={MANUAL_RUN_NOTES[job.job] ?? '외부 API를 호출합니다.'}
            confirmLabel="지금 실행"
            busyLabel="시작하는 중"
            busy={busy}
            error={error}
            onConfirm={confirm}
            onCancel={onCancel}
        />
    )
}
