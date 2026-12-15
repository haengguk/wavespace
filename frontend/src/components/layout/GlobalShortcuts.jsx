import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { usePlayer } from '../../context/playerState'
import useSingleKeyShortcuts from '../../hooks/useSingleKeyShortcuts'
import { MOD_KEY } from '../../utils/platform'
import { openQuickReview } from '../../utils/quickReview'
import { openSearchPalette } from '../../utils/searchPalette'
import { OPEN_SHORTCUTS_EVENT, setSingleKeysEnabled } from '../../utils/shortcuts'
import DialogShell from '../ui/DialogShell'
import Switch from '../ui/Switch'

const SHORTCUTS = [
    { keys: [`${MOD_KEY} K`, '/'], label: '통합 검색 열기' },
    { keys: ['N'], label: '곡·앨범 바로 평가하기', authOnly: true },
    { keys: ['Space'], label: '미리듣기 재생 / 일시정지' },
    { keys: ['←', '→'], label: '미리듣기 5초 이동 (재생 막대)' },
    { keys: [`${MOD_KEY} Enter`], label: '쓴 글·리뷰 바로 올리기' },
    { keys: ['?'], label: '단축키 안내 열기' },
    { keys: ['Esc'], label: '열린 창·메뉴 닫기' },
]

const DIG_SHORTCUTS = [
    { keys: ['←'], label: '넘기기' },
    { keys: ['↑'], label: '평가하기' },
    { keys: ['→'], label: '담기' },
    { keys: ['Z'], label: '방금 넘기거나 담은 곡 되돌리기' },
]

// 끌 수 있는 한 글자 단축키. 조합키·Space·방향키·Esc는 늘 켜 둠
const SINGLE_KEYS = ['/', 'N', '?', 'Z']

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

// 끈 단축키는 줄을 지우지 않고 '꺼짐'으로 바꿔, 스위치를 눌러도 목록이 밀리지 않음
function ShortcutRow({ item, singleKeys, separator = false, className }) {
    const keys = item.keys.filter((key) => singleKeys || !SINGLE_KEYS.includes(key))
    return (
        <div className={`flex items-center justify-between gap-4 ${className}`}>
            <dt className="text-body text-mb-text">{item.label}</dt>
            <dd className="flex min-h-6 shrink-0 items-center gap-1.5">
                {keys.length === 0 && <span className="text-sm text-mb-text-2">꺼짐</span>}
                {keys.map((key, idx) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                        {separator && idx > 0 && <span className="text-sm text-mb-text-2">/</span>}
                        <kbd className="mb-kbd bg-mb-surface">{key}</kbd>
                    </span>
                ))}
            </dd>
        </div>
    )
}

// 입력칸과 열린 대화상자 바깥에서 동작하는 전역 단축키와 안내 창. 한 글자 단축키는 이 창에서 끌 수 있음
export default function GlobalShortcuts() {
    const { user } = useAuth()
    const player = usePlayer()
    const [open, setOpen] = useState(false)
    const dialogRef = useRef(null)
    const singleKeys = useSingleKeyShortcuts()
    const switchId = useId()

    useEffect(() => {
        const handleOpen = () => setOpen(true)
        const handleKeyDown = (event) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
            if (isEditableTarget(event.target)) return
            if (document.querySelector('dialog[open]')) return

            if (singleKeys && event.key === '/' && !event.shiftKey) {
                event.preventDefault()
                openSearchPalette()
                return
            }
            if (singleKeys && (event.key === 'n' || event.key === 'N') && user && !user.emailVerificationPending) {
                event.preventDefault()
                openQuickReview()
                return
            }
            if (singleKeys && (event.key === '?' || (event.key === '/' && event.shiftKey))) {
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
    }, [user, player, singleKeys])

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

                <div className="mt-4 flex items-center justify-between gap-4 border-y border-mb-border py-2">
                    <div className="min-w-0">
                        <label htmlFor={switchId} className="block cursor-pointer text-body font-semibold text-mb-text">한 글자 단축키 사용</label>
                        <p id={`${switchId}-hint`} className="text-sm text-mb-text-2">
                            끄면 {user ? SINGLE_KEYS.join(', ') : '/, ?'} 키가 동작하지 않습니다. <span className="inline-block">이 기기에만 저장됩니다.</span>
                        </p>
                    </div>
                    <Switch id={switchId} checked={singleKeys} onChange={setSingleKeysEnabled} aria-describedby={`${switchId}-hint`} />
                </div>

                <dl className="divide-y divide-mb-border">
                    {visibleShortcuts.map((item) => <ShortcutRow key={item.label} item={item} singleKeys={singleKeys} separator className="py-2.5" />)}
                </dl>

                {user && (
                    <section className="mt-5 border-t border-mb-border pt-4" aria-labelledby="shortcuts-dig-heading">
                        <h3 id="shortcuts-dig-heading" className="text-title font-semibold text-mb-text">디깅 화면</h3>
                        <dl className="mt-2 divide-y divide-mb-border">
                            {DIG_SHORTCUTS.map((item) => <ShortcutRow key={item.label} item={item} singleKeys={singleKeys} className="py-2" />)}
                        </dl>
                    </section>
                )}
            </div>
        </DialogShell>
    )
}
