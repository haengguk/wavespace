import { Plus, SkipForward, Star, Undo2 } from 'lucide-react'
import useSingleKeyShortcuts from '../../hooks/useSingleKeyShortcuts'
import { Button } from '../ui'

const HINTS = [['←', '넘기기'], ['↑', '평가'], ['→', '담기']]
const UNDO_HINT = ['Z', '되돌리기']

// 데스크톱 단축키 안내. 시작 전 화면에서도 같은 줄로 미리 알림. 한 글자 단축키를 껐으면 Z는 빠짐
export function DigKeyHints({ className = '' }) {
    const singleKeys = useSingleKeyShortcuts()
    return (
        <p className={`hidden flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-mb-text-2 md:flex ${className}`} aria-hidden="true">
            {(singleKeys ? [...HINTS, UNDO_HINT] : HINTS).map(([key, label]) => (
                <span key={key} className="flex items-center gap-1 whitespace-nowrap">
                    <kbd className="mb-kbd bg-mb-surface">{key}</kbd>
                    {label}
                </span>
            ))}
        </p>
    )
}

// 카드 아래 판단 버튼. 강조는 담기 하나. 되돌리기는 직전 판단이 넘기기·담기일 때만.
// 저장 중 중복 입력은 화면 쪽에서 무시. 버튼을 잠깐 비활성화하면 포커스가 빠져 키보드 연속 조작이 끊김.
// 모바일 360px에서도 3버튼이 겹치지 않도록 1행 3열, 2행 좌측에 되돌리기를 자연 DOM 순서대로 배치.
// data-toast-above: 저장 실패 알림이 다시 눌러야 할 단추를 덮지 않도록 이 줄 위에 뜸(ToastProvider).
// 데스크톱 단축키 안내(약 300px)는 400px 카드의 두 칸(264px)에 들어가지 않아 3행 전폭에 두고 좁아지면 줄바꿈
export default function DigActions({ canUndo, saving = false, onSkip, onRate, onSave, onUndo }) {
    const busyClass = saving ? 'opacity-70' : ''
    const singleKeys = useSingleKeyShortcuts()
    return (
        <div data-toast-above aria-busy={saving || undefined} className="mt-1.5 grid grid-cols-3 items-center gap-2 md:mt-2 md:gap-y-1">
            <Button variant="secondary" onClick={onSkip} aria-keyshortcuts="ArrowLeft" className={`whitespace-nowrap px-2.5 sm:px-4 ${busyClass}`}>
                <SkipForward className="h-4 w-4 shrink-0" aria-hidden="true" />
                넘기기
            </Button>
            <Button variant="secondary" onClick={onRate} aria-keyshortcuts="ArrowUp" className={`whitespace-nowrap px-2.5 sm:px-4 ${busyClass}`}>
                <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
                평가
            </Button>
            <Button onClick={onSave} aria-keyshortcuts="ArrowRight" className={`whitespace-nowrap px-2.5 sm:px-4 ${busyClass}`}>
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                담기
            </Button>
            {/* 모바일은 한 손 조작이라 44px 그대로, 데스크톱은 Ghost 보조 크기(보이는 36px, 눌림 영역 44px) */}
            <Button
                variant="ghost"
                onClick={onUndo}
                disabled={!canUndo}
                aria-keyshortcuts={singleKeys ? 'Z' : undefined}
                className="justify-self-start whitespace-nowrap px-2.5 md:relative md:h-9 md:px-3 md:before:absolute md:before:-inset-y-1 md:before:inset-x-0 md:before:content-['']"
            >
                <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                되돌리기
            </Button>
            <DigKeyHints className="md:col-span-3" />
        </div>
    )
}
