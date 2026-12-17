import { useLayoutEffect, useRef, useState } from 'react'
import * as RadixSelect from '@radix-ui/react-select'
import { ArrowDownUp, Check, ChevronDown } from 'lucide-react'
import { chipClass } from './chipClass'

// Radix는 빈 문자열 값을 받지 않아 '전체' 같은 빈 선택은 이 값으로 주고받음
const EMPTY_VALUE = '__all__'

// 목록 안의 강조 면 하나. Radix가 열린 목록을 실제로 붙일 때 새로 마운트되므로 첫 배치는 전환 없이 제자리,
// 그 뒤 가리킨 항목이 바뀔 때만 settle 스프링으로 이동. 항목은 data-item으로 찾아 ref 연결 순서와 무관
function HighlightFace({ value }) {
    const ref = useRef(null)
    const placedRef = useRef(false)

    useLayoutEffect(() => {
        const face = ref.current
        if (!face) return
        const item = value == null ? null : face.parentElement?.querySelector(`[data-item="${CSS.escape(value)}"]`)
        if (!item) {
            face.style.opacity = '0'
            return
        }
        const jump = !placedRef.current
        placedRef.current = true
        if (jump) face.style.transition = 'none'
        face.style.opacity = '1'
        face.style.height = `${item.offsetHeight}px`
        face.style.transform = `translateY(${item.offsetTop}px)`
        if (jump) {
            void face.offsetHeight
            face.style.transition = ''
        }
    }, [value])

    return (
        <span
            ref={ref}
            aria-hidden="true"
            className="mb-select-active pointer-events-none absolute inset-x-1 top-0 rounded-md bg-mb-surface-2 opacity-0"
        />
    )
}

// 알약 단추 안의 글. 정렬과 늘 값이 있는 조건은 값을, 걸러 내는 조건은 걸기 전엔 이름을 보임. 온전한 이름은 단추의 aria-label이 전함
function ChipText({ variant, label, value, shown }) {
    return (
        <>
            {variant === 'sort' && <ArrowDownUp className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span className="max-w-[10rem] truncate">{(variant === 'filter' && !value) || !shown ? label : shown}</span>
        </>
    )
}

// '지역 서울 ▾'처럼 라벨과 값이 한 줄로 읽히는 선택 상자. 기능은 Radix Select(키보드·타이프어헤드·포커스 복귀),
// 열림·닫힘은 data-state 키프레임(.mb-select-pop), 항목 사이를 미끄러지는 강조 면은 요소 하나의 이동(.mb-select-active)
// options: [{ value, label, disabled }]. value ''은 '전체' 같은 빈 선택.
// container: 목록을 붙일 요소. 최상위 층(popover) 안에서는 그 요소를 넘겨야 목록이 뒤에 가려지지 않음. compact는 달력처럼 좁은 자리의 짧은 목록.
// open·onOpenChange: 여러 상자 중 하나만 열리게 쓰는 쪽에서 열림을 정할 때
// 달력이 목록보다 먼저 숨으면 닫힘 애니메이션이 끝나지 않아 화면 누름 잠금이 남으므로, compact는 닫힘 애니메이션 없이 바로 제거
// variant: inline(글자만) | sort·value(늘 값이 있는 회색 알약, sort는 정렬 아이콘) | filter(값이 걸리면 검정 알약)
export default function Select({ label, value, options, onChange, display, disabled = false, variant = 'inline', container, compact = false, open: openProp, onOpenChange, onCloseAutoFocus, className = '' }) {
    const [ownOpen, setOwnOpen] = useState(false)
    const open = openProp ?? ownOpen
    // 키보드·포인터로 가리킨 항목. 강조 면이 이 항목으로 옮겨 감
    const [highlighted, setHighlighted] = useState(null)
    // 눌러서 열면 Radix가 항목에 옮긴 초점에도 브라우저가 테두리를 그려, 키보드로 열거나 옮길 때만 보이게 함
    const [byPointer, setByPointer] = useState(false)
    const pressedOpenRef = useRef(false)
    const current = options.find((option) => option.value === value)
    const shown = display ?? current?.label
    const chip = variant !== 'inline'

    const changeOpen = (next) => {
        setOwnOpen(next)
        onOpenChange?.(next)
        if (next) setHighlighted(value || EMPTY_VALUE)
    }

    return (
        <RadixSelect.Root
            value={value || EMPTY_VALUE}
            onValueChange={(next) => onChange(next === EMPTY_VALUE ? '' : next)}
            open={open}
            onOpenChange={changeOpen}
            disabled={disabled}
        >
            <RadixSelect.Trigger
                aria-label={`${label} ${shown ?? ''}`}
                onPointerDown={() => {
                    setByPointer(true)
                    pressedOpenRef.current = open
                }}
                // 목록이 열린 동안에도 단추가 눌리는 자리(달력 안)에서는 Radix가 터치를 다시 여는 것으로 처리하므로 직접 닫음
                onClick={(event) => {
                    if (!pressedOpenRef.current) return
                    pressedOpenRef.current = false
                    event.preventDefault()
                    changeOpen(false)
                }}
                onKeyDown={() => setByPointer(false)}
                className={chip
                    ? `${chipClass(variant === 'filter' && Boolean(value))} gap-1.5 disabled:pointer-events-none disabled:opacity-50 ${className}`
                    : `group relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg pl-2 pr-7 text-sm text-mb-text-2 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] disabled:pointer-events-none disabled:opacity-50 data-[state=open]:bg-mb-surface-2 ${className}`}
            >
                {/* 닫혀 있을 때는 목록을 그리지 않아 Radix의 Value 대신 직접 표시 */}
                {chip ? <ChipText variant={variant} label={label} value={value} shown={shown} /> : (
                    <>
                        <span>{label}</span>
                        <span className="max-w-[10rem] truncate font-semibold text-mb-text">{shown}</span>
                    </>
                )}
                <span aria-hidden="true" className={`pointer-events-none flex ${chip ? '-mr-1' : 'absolute right-2'}`}>
                    <ChevronDown className="mb-chevron-flip h-4 w-4" data-flipped={open || undefined} />
                </span>
            </RadixSelect.Trigger>

            <RadixSelect.Portal container={container}>
                <RadixSelect.Content
                    position="popper"
                    side="bottom"
                    align="start"
                    sideOffset={8}
                    collisionPadding={8}
                    data-pointer-focus={byPointer ? '' : undefined}
                    onKeyDown={() => setByPointer(false)}
                    onCloseAutoFocus={onCloseAutoFocus}
                    // 닫히는 동안에는 눌림 차단
                    className={`mb-select-pop z-50 ${compact ? 'min-w-[var(--radix-select-trigger-width)] data-[state=closed]:!animate-none' : 'min-w-[max(var(--radix-select-trigger-width),11rem)]'} overflow-hidden mb-float data-[state=closed]:pointer-events-none`}
                >
                    <RadixSelect.Viewport className={`${compact ? 'max-h-[min(272px,var(--radix-select-content-available-height))]' : 'max-h-[min(480px,var(--radix-select-content-available-height))]'} p-1`}>
                        <HighlightFace value={highlighted} />
                        {options.map((option) => {
                            const itemValue = option.value || EMPTY_VALUE
                            const selected = itemValue === (value || EMPTY_VALUE)
                            return (
                                <RadixSelect.Item
                                    key={itemValue}
                                    data-item={itemValue}
                                    value={itemValue}
                                    disabled={option.disabled}
                                    // Radix가 포인터·키보드로 가리킨 항목에 포커스를 줌
                                    onFocus={() => setHighlighted(itemValue)}
                                    className={`relative flex h-11 cursor-pointer select-none items-center justify-between gap-3 rounded-md px-3 text-title outline-none data-[disabled]:cursor-default data-[disabled]:text-mb-text-3 ${selected ? 'font-semibold text-mb-accent-text' : 'text-mb-text'}`}
                                >
                                    <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                                    <RadixSelect.ItemIndicator className="flex">
                                        <Check className="h-4 w-4" aria-hidden="true" />
                                    </RadixSelect.ItemIndicator>
                                </RadixSelect.Item>
                            )
                        })}
                    </RadixSelect.Viewport>
                </RadixSelect.Content>
            </RadixSelect.Portal>
        </RadixSelect.Root>
    )
}
