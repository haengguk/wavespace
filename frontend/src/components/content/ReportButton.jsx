import { useState } from 'react'
import { Flag } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { Button } from '../ui'
import ReportDialog from './ReportDialog'

// targetType: REVIEW | POST | POST_COMMENT | LIST. 로그인하지 않으면 신고 API를 쓸 수 없으므로 그리지 않음
export default function ReportButton({ targetType, targetId, label = '신고' }) {
    const { user } = useAuth()
    const [opened, setOpened] = useState(false)

    if (!user) return null

    return (
        <>
            <Button variant="ghost" size="sm" onClick={() => setOpened(true)} aria-haspopup="dialog">
                <Flag className="h-4 w-4" aria-hidden="true" />
                {label}
            </Button>
            {opened && <ReportDialog targetType={targetType} targetId={targetId} onClose={() => setOpened(false)} />}
        </>
    )
}
