import { Plus, SkipForward, Star, Undo2 } from 'lucide-react'
import { Button } from '../ui'

const HINTS = [['←', '넘기기'], ['↑', '평가'], ['→', '담기'], ['Z', '되돌리기']]

// 카드 아래 판단 버튼. 강조는 담기 하나. 되돌리기는 직전 판단이 넘기기·담기일 때만.
// 저장 중 중복 입력은 화면 쪽에서 무시. 버튼을 잠깐 비활성화하면 포커스가 빠져 키보드 연속 조작이 끊김.
// 모바일은 한 화면에 들어오도록 되돌리기를 아이콘으로 줄여 같은 줄 맨 앞에, 데스크톱은 둘째 줄에 단축키 안내와 함께
export default function DigActions({ canUndo, onSkip, onRate, onSave, onUndo }) {
    return (
        <div className="mt-1 grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] items-center gap-2 md:mt-2 md:grid-cols-3 md:gap-y-1">
            <Button variant="secondary" onClick={onSkip} aria-keyshortcuts="ArrowLeft">
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                넘기기
            </Button>
            <Button variant="secondary" onClick={onRate} aria-keyshortcuts="ArrowUp">
                <Star className="h-4 w-4" aria-hidden="true" />
                평가
            </Button>
            <Button onClick={onSave} aria-keyshortcuts="ArrowRight">
                <Plus className="h-4 w-4" aria-hidden="true" />
                담기
            </Button>
            <Button
                variant="ghost"
                onClick={onUndo}
                disabled={!canUndo}
                aria-keyshortcuts="Z"
                aria-label="되돌리기"
                className="px-0 max-md:order-first md:h-9 md:justify-self-start md:px-3"
            >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden md:inline">되돌리기</span>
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
