import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { ErrorNotice } from '../ui'

export const MAX_BANNER_BYTES = 5 * 1024 * 1024

const OVERLAY_BUTTON = 'mb-press inline-flex h-11 items-center rounded-lg bg-mb-surface px-3.5 text-sm font-semibold text-mb-text hover:bg-mb-surface-2'

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png'])

function validate(file) {
    if (!ACCEPTED_TYPES.has(file.type)) return 'JPG 또는 PNG 이미지만 올릴 수 있습니다.'
    if (file.size > MAX_BANNER_BYTES) return '5MB 이하 이미지만 올릴 수 있습니다.'
    return ''
}

function revokeIfBlob(url) {
    if (typeof url === 'string' && url.startsWith('blob:')) {
        URL.revokeObjectURL(url)
    }
}

// 리스트 배너 고르기. 눌러서 고르거나 끌어다 놓으면 16:9 칸에 꽉 찬 미리보기.
// value는 { file, url, path } 또는 null. 로컬 Object URL만 교체·삭제·언마운트 시 해제
export default function ListBannerPicker({ value, onChange }) {
    const inputRef = useRef(null)
    const pickButtonRef = useRef(null)
    const urlRef = useRef(value?.url ?? null)
    const focusPickRef = useRef(false)
    const [dragging, setDragging] = useState(false)
    const [error, setError] = useState('')
    const errorId = useId()

    useEffect(() => {
        const nextUrl = value?.url ?? null
        if (urlRef.current && urlRef.current !== nextUrl) {
            revokeIfBlob(urlRef.current)
        }
        urlRef.current = nextUrl
    }, [value?.url])

    // StrictMode의 가짜 언마운트 때는 아직 고른 이미지가 없어 해제할 URL 없음
    useEffect(() => () => {
        revokeIfBlob(urlRef.current)
    }, [])

    useEffect(() => {
        if (value || !focusPickRef.current) return
        focusPickRef.current = false
        pickButtonRef.current?.focus()
    }, [value])

    const replace = (next) => {
        revokeIfBlob(urlRef.current)
        urlRef.current = next?.url ?? null
        onChange(next)
    }

    const accept = (file) => {
        if (!file) return
        const reason = validate(file)
        setError(reason)
        if (reason) return
        replace({ file, url: URL.createObjectURL(file), path: null })
    }

    const openPicker = () => inputRef.current?.click()

    const remove = () => {
        setError('')
        focusPickRef.current = true
        replace(null)
    }

    const dragProps = {
        onDragOver: (event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
            setDragging(true)
        },
        // 안쪽 요소로 옮겨 갈 때 생기는 dragleave는 무시
        onDragLeave: (event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
        },
        onDrop: (event) => {
            event.preventDefault()
            setDragging(false)
            accept(event.dataTransfer.files?.[0])
        },
    }

    return (
        <div>
            <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                    accept(event.target.files?.[0])
                    // 같은 파일을 지웠다가 다시 골라도 change가 오도록 비움
                    event.target.value = ''
                }}
            />

            {value ? (
                <div
                    {...dragProps}
                    className={`group relative aspect-[16/9] overflow-hidden rounded-lg bg-mb-surface-2 ${dragging ? 'outline outline-2 outline-offset-2 outline-mb-accent' : ''}`}
                >
                    <img src={value.url} alt="배너 미리보기" className="h-full w-full object-cover" />
                    {/* 리스트 상세 배너는 16:5에 높이 240px 상한이라 가장 넓은 폭(1152px)에서 가운데 약 37%만 보임.
                        어느 화면에서나 보이는 그 띠 밖(위·아래 각 31.5%)을 어둡게 */}
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[31.5%] bg-black/40" />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[31.5%] bg-black/40" />
                    {/* 포인터를 올리거나 단추에 초점이 오면 나타남. 호버가 없는 터치 기기는 늘 보임 */}
                    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0">
                        <button type="button" onClick={openPicker} className={OVERLAY_BUTTON} aria-describedby={error ? errorId : undefined}>변경</button>
                        <button type="button" onClick={remove} className={OVERLAY_BUTTON}>삭제</button>
                    </div>
                </div>
            ) : (
                <button
                    type="button"
                    ref={pickButtonRef}
                    onClick={openPicker}
                    {...dragProps}
                    aria-describedby={error ? errorId : undefined}
                    className={`flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-mb-text-2 transition-colors ${dragging ? 'border-mb-accent bg-mb-accent-soft text-mb-accent-text' : 'border-mb-input-border bg-mb-surface-2 hover:bg-mb-surface-3'}`}
                >
                    <ImagePlus className="h-7 w-7" aria-hidden="true" />
                    <span className="text-title font-semibold text-mb-text">배너 이미지 선택</span>
                    <span className="text-sm">끌어다 놓거나 눌러서 고르기 · 5MB 이하</span>
                </button>
            )}

            {value && <p className="mt-2 text-sm text-mb-text-2">리스트 화면에서 늘 보이는 부분은 밝은 띠입니다. 좁은 화면에서는 위아래가 조금 더 보입니다.</p>}
            <ErrorNotice id={errorId} className="mt-2">{error}</ErrorNotice>
        </div>
    )
}
