import { Plus } from 'lucide-react'
import { Button } from '../ui'

// 내 프로필 리스트 탭의 '새 리스트'. 최애의 '편집'과 같은 가벼운 글자 단추
export default function NewListLink({ className = '' }) {
    return (
        <Button variant="ghost" size="sm" to="/lists/new" className={`!text-sm ${className}`}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            새 리스트
        </Button>
    )
}
