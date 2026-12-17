import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { dialogPointerFocusProps, openedByPointer } from './pointerFocus'

const CLOSE_MS = 150
const SWIPE_CLOSE_PX = 80

const VARIANT_CLASSES = {
    modal: 'rounded-2xl',
    sheet: 'rounded-2xl max-md:mb-0 max-md:mt-auto max-md:w-full max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-2xl max-md:border-x-0 max-md:border-b-0 max-md:pb-[env(safe-area-inset-bottom)]',
    fullscreen: 'rounded-2xl max-md:m-0 max-md:h-dvh max-md:max-h-none max-md:w-full max-md:max-w-none max-md:rounded-none',
}

// 공용 네이티브 <dialog> 껍데기. 바깥 클릭 안전 판정·닫힘 전환·모바일 바텀 시트(스와이프 닫기 포함) 지원.
// 누르거나 터치해 연 창은 옮겨 준 첫 초점에 테두리를 그리지 않고, 키보드로 옮기기 시작하면 그림(pointerFocus.js)
const DialogShell = forwardRef(function DialogShell({
    variant = 'modal',
    sizeClass = 'w-[min(440px,calc(100%-32px))]',
    preventClose = false,
    closeOnBackdrop = true,
    animateClose = true,
    onClose,
    onRequestClose,
    initialFocusRef,
    className = '',
    children,
    ...rest
}, ref) {
    const dialogRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const closeTimerRef = useRef(0)
    const dragRef = useRef({ active: false, startY: 0, deltaY: 0 })
    const [closing, setClosing] = useState(false)

    const performClose = () => {
        if (preventClose) return
        const dialog = dialogRef.current
        if (!dialog || closeTimerRef.current) return
        if (!animateClose || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialog.close()
            return
        }
        setClosing(true)
        closeTimerRef.current = window.setTimeout(() => dialog.close(), CLOSE_MS)
    }

    const requestClose = () => {
        if (preventClose) return
        if (onRequestClose) {
            onRequestClose()
            return
        }
        performClose()
    }

    const handleGrabDown = (event) => {
        if (preventClose || event.pointerType !== 'touch') return
        dragRef.current = { active: true, startY: event.clientY, deltaY: 0 }
        event.currentTarget.setPointerCapture?.(event.pointerId)
        if (dialogRef.current) dialogRef.current.style.transition = 'none'
    }

    const handleGrabMove = (event) => {
        const state = dragRef.current
        if (!state.active) return
        const deltaY = Math.max(0, event.clientY - state.startY)
        state.deltaY = deltaY
        if (dialogRef.current) dialogRef.current.style.transform = `translateY(${deltaY}px)`
    }

    const finishGrab = (allowClose) => {
        const state = dragRef.current
        if (!state.active) return
        const deltaY = state.deltaY
        state.active = false
        state.deltaY = 0
        if (dialogRef.current) {
            dialogRef.current.style.transition = ''
            dialogRef.current.style.transform = ''
        }
        if (allowClose && deltaY >= SWIPE_CLOSE_PX) requestClose()
    }

    useImperativeHandle(ref, () => ({
        close: performClose,
        closeNow: () => dialogRef.current?.close(),
        node: dialogRef.current,
    }))

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) {
            // showModal이 첫 초점을 옮기므로 표식이 먼저
            if (openedByPointer()) dialog.dataset.pointerFocus = ''
            dialog.showModal()
        }
        initialFocusRef?.current?.focus()
        return () => window.clearTimeout(closeTimerRef.current)
    }, [initialFocusRef])

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
            onClick={(event) => {
                if (closeOnBackdrop && event.target === dialogRef.current && pressedBackdrop.current) requestClose()
            }}
            onCancel={(event) => {
                event.preventDefault()
                requestClose()
            }}
            className={`mb-dialog ${variant === 'sheet' ? 'mb-sheet' : ''} ${closing ? 'mb-dialog-closing' : ''} ${sizeClass} ${VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.modal} border-0 bg-mb-surface p-0 text-mb-text shadow-[0_12px_40px_-12px_rgba(0,0,0,0.25)] backdrop:bg-black/40 ${className}`}
            {...rest}
            {...dialogPointerFocusProps}
        >
            {variant === 'sheet' && (
                <div
                    aria-hidden="true"
                    onPointerDown={handleGrabDown}
                    onPointerMove={handleGrabMove}
                    onPointerUp={() => finishGrab(true)}
                    onPointerCancel={() => finishGrab(false)}
                    className="flex touch-none justify-center pb-1 pt-3 md:hidden"
                >
                    <span className="h-1 w-9 rounded-full bg-mb-border" />
                </div>
            )}
            {children}
        </dialog>
    )
})

export default DialogShell
