import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { usePlayer } from '../../context/playerState'
import { MOD_KEY } from '../../utils/platform'
import { openQuickReview } from '../../utils/quickReview'
import { openSearchPalette } from '../../utils/searchPalette'
import { OPEN_SHORTCUTS_EVENT } from '../../utils/shortcuts'
import DialogShell from '../ui/DialogShell'

const SHORTCUTS = [
    { keys: [`${MOD_KEY} K`, '/'], label: '통합 검색 열기' },
    { keys: ['N'], label: '곡·앨범 바로 평가하기', authOnly: true },
    { keys: ['Space'], label: '미리듣기 재생 / 일시정지' },
    { keys: ['←', '→'], label: '미리듣기 5초 이동 (재생 막대)' },
    { keys: [`${MOD_KEY} Enter`], label: '글쓰기·리뷰 바로 등록' },
    { keys: ['?'], label: '단축키 안내 열기' },
    { keys: ['Esc'], label: '열린 창·메뉴 닫기' },
]

const DIG_SHORTCUTS = [
    { keys: ['←'], label: '넘기기' },
    { keys: ['↑'], label: '평가하기' },
    { keys: ['→'], label: '담기' },
    { keys: ['Z'], label: '방금 판단 되돌리기' },
]

const isEditableTarget = (target) => {
    if (!target || target.nodeType !== 1) return false
    if (target.isContentEditable) return true
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.closest('[contenteditable="true"]'))
}

const isInteractiveTarget = (target) => {
    if (!target || target.nodeType !== 1) return false
    return Boolean(target.closest('button, a, [role="button"], [role="checkbox"], [role="radio"], [role="tab"], [role="slider"]'))
}

// 입력칸과 열린 대화상자 바깥에서 동작하는 전역 단축키와 안내 창
export default function GlobalShortcuts() {
    const { user } = useAuth()
    const player = usePlayer()
    const [open, setOpen] = useState(false)
    const dialogRef = useRef(null)

    useEffect(() => {
        const handleOpen = () => setOpen(true)
        const handleKeyDown = (event) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
            if (isEditableTarget(event.target)) return
            if (document.querySelector('dialog[open]')) return

            if (event.key === '/' && !event.shiftKey) {
                event.preventDefault()
                openSearchPalette()
                return
            }
            if ((event.key === 'n' || event.key === 'N') && user && !user.emailVerificationPending) {
                event.preventDefault()
                openQuickReview()
                return
            }
            if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
                event.preventDefault()
                setOpen(true)
                return
            }
            if (event.key === ' ' && player.current && !isInteractiveTarget(event.target)) {
                event.preventDefault()
                player.toggle()
            }
        }

        window.addEventListener(OPEN_SHORTCUTS_EVENT, handleOpen)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            window.removeEventListener(OPEN_SHORTCUTS_EVENT, handleOpen)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [user, player])

    if (!open) return null

    const visibleShortcuts = SHORTCUTS.filter((item) => !item.authOnly || Boolean(user))

    return (
        <DialogShell
            ref={dialogRef}
            variant="sheet"
            sizeClass="w-[min(460px,calc(100%-32px))]"
            onClose={() => setOpen(false)}
            aria-labelledby="shortcuts-dialog-title"
        >
            <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                    <h2 id="shortcuts-dialog-title" className="text-xl font-semibold text-mb-text">키보드 단축키</h2>
                    <button
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        aria-label="닫기"
                        className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                <p className="mt-1 text-sm text-mb-text-2">입력칸 밖에서 바로 쓸 수 있습니다.</p>

                <dl className="mt-4 divide-y divide-mb-border">
                    {visibleShortcuts.map((item) => (
                        <div key={item.label} className="flex items-center justify-between gap-4 py-2.5">
                            <dt className="text-body text-mb-text">{item.label}</dt>
                            <dd className="flex shrink-0 items-center gap-1.5">
                                {item.keys.map((key, idx) => (
                                    <span key={key} className="inline-flex items-center gap-1.5">
                                        {idx > 0 && <span className="text-sm text-mb-text-2">/</span>}
                                        <kbd className="mb-kbd bg-mb-surface">{key}</kbd>
                                    </span>
                                ))}
                            </dd>
                        </div>
                    ))}
                </dl>

                {user && (
                    <section className="mt-5 border-t border-mb-border pt-4" aria-labelledby="shortcuts-dig-heading">
                        <h3 id="shortcuts-dig-heading" className="text-title font-semibold text-mb-text">디깅 화면</h3>
                        <dl className="mt-2 divide-y divide-mb-border">
                            {DIG_SHORTCUTS.map((item) => (
                                <div key={item.label} className="flex items-center justify-between gap-4 py-2">
                                    <dt className="text-body text-mb-text">{item.label}</dt>
                                    <dd className="flex shrink-0 items-center gap-1.5">
                                        {item.keys.map((key) => (
                                            <kbd key={key} className="mb-kbd bg-mb-surface">{key}</kbd>
                                        ))}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}
            </div>
        </DialogShell>
    )
}
