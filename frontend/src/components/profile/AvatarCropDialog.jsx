import { useCallback, useEffect, useRef, useState } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import api from '../../api/axios'
import { Button, ErrorNotice } from '../ui'
import { MAX_ZOOM, MIN_ZOOM, clamp, clampOffset, renderCrop } from '../../utils/avatarCrop'
import { logError } from '../../utils/logError'

const KEY_STEP = 0.02
const KEY_STEP_LARGE = 0.08
const ZOOM_STEP = 0.1

// 열려 있는 동안만 마운트. 끌기·확대 막대·휠·키보드(화살표, +/-)로 원 안에 담길 부분을 고름
export default function AvatarCropDialog({ image, src, onCancel, onSaved }) {
    const dialogRef = useRef(null)
    const viewRef = useRef(null)
    const dragRef = useRef(null)
    const [zoom, setZoom] = useState(MIN_ZOOM)
    const [offset, setOffset] = useState({ x: 0, y: 0 })
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    const width = image.naturalWidth
    const height = image.naturalHeight
    const short = Math.min(width, height)

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        viewRef.current?.focus()
    }, [])

    const applyZoom = useCallback((next) => {
        const nextZoom = clamp(next, MIN_ZOOM, MAX_ZOOM)
        setZoom(nextZoom)
        setOffset((current) => clampOffset(current, nextZoom, width, height))
    }, [width, height])

    const moveBy = (dx, dy) => {
        setOffset((current) => clampOffset({ x: current.x + dx, y: current.y + dy }, zoom, width, height))
    }

    // 휠은 페이지 스크롤을 막아야 해서 passive가 아닌 리스너로 직접 연결
    useEffect(() => {
        const view = viewRef.current
        if (!view || saving) return undefined
        const handleWheel = (event) => {
            event.preventDefault()
            applyZoom(zoom * Math.exp(-event.deltaY * 0.002))
        }
        view.addEventListener('wheel', handleWheel, { passive: false })
        return () => view.removeEventListener('wheel', handleWheel)
    }, [applyZoom, zoom, saving])

    const handlePointerDown = (event) => {
        if (saving) return
        event.currentTarget.setPointerCapture(event.pointerId)
        dragRef.current = { x: event.clientX, y: event.clientY }
    }

    const handlePointerMove = (event) => {
        const drag = dragRef.current
        const view = viewRef.current
        if (!drag || !view) return
        // 위치 단위가 창 한 변이라 끈 거리를 창 너비로 나누면 사진이 손가락을 그대로 따라옴
        const size = view.clientWidth
        moveBy((event.clientX - drag.x) / size, (event.clientY - drag.y) / size)
        dragRef.current = { x: event.clientX, y: event.clientY }
    }

    const endDrag = () => {
        dragRef.current = null
    }

    const handleKeyDown = (event) => {
        const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
        if (moves[event.key]) {
            event.preventDefault()
            moveBy(...moves[event.key])
        } else if (event.key === '+' || event.key === '=') {
            event.preventDefault()
            applyZoom(zoom + ZOOM_STEP)
        } else if (event.key === '-') {
            event.preventDefault()
            applyZoom(zoom - ZOOM_STEP)
        }
    }

    const handleSave = async () => {
        setSaving(true)
        setError('')
        try {
            const blob = await renderCrop(image, zoom, offset)
            const form = new FormData()
            form.append('file', blob, 'avatar.jpg')
            const response = await api.put('/api/users/me/avatar', form, {
                headers: { 'Content-Type': 'multipart/form-data' },
            })
            onSaved(response.data.avatarPath)
        } catch (saveError) {
            logError('프로필 사진을 올리지 못했습니다.', saveError)
            setError(saveError.response?.data?.message || '사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setSaving(false)
        }
    }

    const scale = zoom / short
    const imageStyle = {
        width: `${width * scale * 100}%`,
        height: `${height * scale * 100}%`,
        left: `${(0.5 + offset.x) * 100}%`,
        top: `${(0.5 + offset.y) * 100}%`,
    }

    return (
        <dialog
            ref={dialogRef}
            onClose={onCancel}
            onCancel={(event) => { if (saving) event.preventDefault() }}
            aria-labelledby="avatar-crop-title"
            aria-describedby="avatar-crop-desc"
            className="mb-dialog w-[min(400px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40"
        >
            <div className="p-5">
                <h2 id="avatar-crop-title" className="text-xl font-semibold">사진 자르기</h2>
                <p id="avatar-crop-desc" className="mt-1 text-sm text-mb-text-2">
                    끌어서 위치를 맞추고 아래 막대로 크기를 조절하세요. 원 안에 보이는 부분이 프로필 사진으로 저장됩니다.
                </p>

                <div
                    ref={viewRef}
                    tabIndex={0}
                    role="group"
                    aria-label="사진 위치. 화살표 키로 옮기고 +, - 키로 확대하거나 줄입니다"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onKeyDown={handleKeyDown}
                    className={`relative mx-auto mt-4 aspect-square w-full max-w-[320px] touch-none select-none overflow-hidden rounded-lg bg-mb-text ${saving ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
                >
                    <img
                        src={src}
                        alt=""
                        draggable={false}
                        style={imageStyle}
                        className="pointer-events-none absolute max-w-none -translate-x-1/2 -translate-y-1/2"
                    />
                    {/* 원 바깥을 어둡게 덮는 판. 원 테두리는 사진 위 어디서나 보이도록 흰 선 */}
                    <svg viewBox="0 0 100 100" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
                        <path d="M0 0H100V100H0Z M50 0A50 50 0 1 0 50.001 0Z" fillRule="evenodd" fill="rgb(0 0 0 / 0.55)" />
                        <circle cx="50" cy="50" r="49.75" fill="none" stroke="rgb(255 255 255 / 0.85)" strokeWidth="0.5" />
                    </svg>
                </div>

                <div className="mx-auto mt-4 flex max-w-[320px] items-center gap-3">
                    <button
                        type="button"
                        onClick={() => applyZoom(zoom - ZOOM_STEP * 3)}
                        disabled={saving || zoom <= MIN_ZOOM}
                        aria-label="줄이기"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:opacity-50"
                    >
                        <ZoomOut className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <input
                        type="range"
                        min={MIN_ZOOM}
                        max={MAX_ZOOM}
                        step={0.01}
                        value={zoom}
                        disabled={saving}
                        onChange={(event) => applyZoom(Number(event.target.value))}
                        aria-label="확대"
                        aria-valuetext={`${zoom.toFixed(1)}배`}
                        style={{ '--mb-range-fill': `${(zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM) * 100}%` }}
                        className="mb-range min-w-0 flex-1"
                    />
                    <button
                        type="button"
                        onClick={() => applyZoom(zoom + ZOOM_STEP * 3)}
                        disabled={saving || zoom >= MAX_ZOOM}
                        aria-label="키우기"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:opacity-50"
                    >
                        <ZoomIn className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <ErrorNotice className="mt-3">{error}</ErrorNotice>
                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="secondary" disabled={saving} onClick={() => dialogRef.current?.close()}>취소</Button>
                    <Button loading={saving} onClick={handleSave}>{saving ? '올리는 중' : '저장'}</Button>
                </div>
            </div>
        </dialog>
    )
}
