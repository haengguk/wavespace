import { LoaderCircle } from 'lucide-react'
import Tooltip from './Tooltip'

// 커버 카드 오른쪽 위에 겹치는 원형 단추(CoverCard의 action). 보이는 원은 36px, 눌림 영역은 44px.
// 마우스는 카드(.group)에 올리거나 초점을 받을 때만, 터치 기기는 늘 보임. label에는 대상 이름까지, tooltip은 짧은 동작 이름만
export default function CoverAction({ icon, label, tooltip = label, loading = false, onClick }) {
    const Icon = loading ? LoaderCircle : icon
    return (
        <Tooltip label={tooltip}>
            <button
                type="button"
                onClick={onClick}
                disabled={loading}
                aria-label={label}
                className={`mb-tap relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white transition-opacity duration-150 before:absolute before:-inset-1 before:content-[''] hover:bg-black/80 focus-visible:opacity-100 group-hover:opacity-100 ${loading ? '' : '[@media(hover:hover)_and_(pointer:fine)]:opacity-0'}`}
            >
                <Icon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
        </Tooltip>
    )
}
