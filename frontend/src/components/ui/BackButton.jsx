import { ArrowLeft } from 'lucide-react'
import Button from './Button'

// 상세 화면 공용 뒤로가기 단추. ghost 스타일로 시선을 본문과 히어로에 남김
export default function BackButton({ to, onClick, label = '뒤로', className = '' }) {
    return (
        <Button variant="ghost" to={to} onClick={onClick} className={`-ml-4 max-w-full ${className}`}>
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
        </Button>
    )
}
