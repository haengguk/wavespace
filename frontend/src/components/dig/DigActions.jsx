import { Plus, SkipForward, Star, Undo2 } from 'lucide-react'
import { Button } from '../ui'

const HINTS = [['←', '넘기기'], ['↑', '평가'], ['→', '담기'], ['Z', '되돌리기']]

// 카드 아래 판단 버튼. 강조는 담기 하나. 되돌리기는 직전 판단이 넘기기·담기일 때만.
// 저장 중 중복 입력은 화면 쪽에서 무시. 버튼을 잠깐 비활성화하면 포커스가 빠져 키보드 연속 조작이 끊김.
// 모바일 360px에서도 3버튼이 겹치지 않도록 1행 3열, 2행 좌측에 되돌리기를 자연 DOM 순서대로 배치
export default function DigActions({ canUndo, saving = false, onSkip, onRate, onSave, onUndo }) {
    const busyClass = saving ? 'opacity-70' : ''
    return (
        <div aria-busy={saving || undefined} className="mt-1.5 grid grid-cols-3 items-center gap-2 md:mt-2 md:gap-y-1">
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
            <Button
                variant="ghost"
                onClick={onUndo}
                disabled={!canUndo}
                aria-keyshortcuts="Z"
                className="h-10 justify-self-start whitespace-nowrap px-2.5 md:h-9 md:px-3"
            >
                <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                되돌리기
            </Button>
            <p className="hidden items-center justify-end gap-3 text-sm text-mb-text-2 md:col-span-2 md:flex" aria-hidden="true">
                {HINTS.map(([key, label]) => (
                    <span key={key} className="flex items-center gap-1">
                        <kbd className="mb-kbd bg-mb-surface">{key}</kbd>
                        {label}
                    </span>
                ))}
            </p>
        </div>
    )
}
