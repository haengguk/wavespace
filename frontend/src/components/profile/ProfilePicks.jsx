import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { ActionSheet, Button, CoverArt, ErrorNotice, SectionHeader, Skeleton } from '../ui'
import PickDialog from './PickDialog'
import { PROFILE_PICKS_GRID } from './profileLayout'

const SLOT_COUNT = 4
// 네 칸이 프로필 본문 폭을 빈틈없이 채움
const GRID = PROFILE_PICKS_GRID
const TYPE_LABEL = { SONG: '곡', ALBUM: '앨범' }
const emptySlots = () => Array.from({ length: SLOT_COUNT }, () => null)

// 서버 응답은 칸 번호(1~4)가 붙은 목록이고, 화면은 칸 순서 배열로 다룬다.
const toSlots = (picks) => {
    const slots = emptySlots()
    picks.forEach((pick) => {
        if (pick.position >= 1 && pick.position <= SLOT_COUNT) slots[pick.position - 1] = pick
    })
    return slots
}

const toBody = (slots) => slots
    .map((pick, index) => (pick ? { position: index + 1, type: pick.type, itunesId: Number(pick.itunesId) } : null))
    .filter(Boolean)

const pickPath = (pick) => (pick.type === 'ALBUM' ? `/albums/${pick.itunesId}` : `/songs/${pick.itunesId}`)

function PickCover({ pick, slot, onMobileEdit }) {
    const cover = (
        <div className="mb-cover-lift relative">
            <CoverArt src={pick.imageUrl?.replace('100x100', '300x300')} alt="" className="w-full" />
            {onMobileEdit && (
                <span aria-hidden="true" className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-mb-text/80 text-white sm:hidden">
                    <Pencil className="h-3.5 w-3.5" />
                </span>
            )}
        </div>
    )
    const meta = (
        <>
            <p className="mt-1.5 truncate text-sm font-semibold leading-snug text-mb-text sm:mt-2 sm:line-clamp-2 sm:whitespace-normal sm:text-body">{pick.title}</p>
            <p className="truncate text-sm text-mb-text-2 sm:line-clamp-2 sm:whitespace-normal">
                {[TYPE_LABEL[pick.type], pick.artist].filter(Boolean).join(' · ')}
            </p>
        </>
    )
    return (
        <>
            {onMobileEdit && (
                <button
                    type="button"
                    onClick={onMobileEdit}
                    aria-label={`${pick.title} 편집 옵션 열기`}
                    className="group block w-full min-w-0 rounded text-left sm:hidden"
                >
                    {cover}
                    {meta}
                </button>
            )}
            <Link
                to={pickPath(pick)}
                aria-label={`${slot}번째 최애, ${TYPE_LABEL[pick.type]} ${pick.title}`}
                className={`group block min-w-0 rounded ${onMobileEdit ? 'hidden sm:block' : ''}`}
            >
                {cover}
                {meta}
            </Link>
        </>
    )
}

function EditableSlot({ pick, index, editing, saving, onAdd, onMove, onRemove, onMobileAction }) {
    const slot = index + 1
    if (!pick) {
        return (
            <li className="min-w-0" data-slot={index}>
                <button
                    type="button"
                    data-act="add"
                    disabled={saving}
                    onClick={() => onAdd(index)}
                    aria-label={`${slot}번째 최애 추가`}
                    className="mb-tap flex aspect-square w-full flex-col items-center justify-center gap-0.5 rounded bg-mb-surface-2 text-mb-text-2 hover:text-mb-text disabled:cursor-not-allowed disabled:opacity-50 sm:gap-1"
                >
                    <Plus className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                    <span className="text-sm font-semibold sm:text-title">추가</span>
                </button>
            </li>
        )
    }
    return (
        <li className="min-w-0" data-slot={index}>
            <PickCover pick={pick} slot={slot} onMobileEdit={editing ? () => onMobileAction(index) : undefined} />
            {editing && (
                <div className="mb-fade-in mt-1.5 hidden flex-wrap items-center gap-0.5 sm:flex md:gap-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        data-act="back"
                        className="px-1.5"
                        disabled={saving || index === 0}
                        onClick={() => onMove(index, -1)}
                        aria-label={`${pick.title} 앞으로 옮기기`}
                    >
                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        data-act="forward"
                        className="px-1.5"
                        disabled={saving || index === SLOT_COUNT - 1}
                        onClick={() => onMove(index, 1)}
                        aria-label={`${pick.title} 뒤로 옮기기`}
                    >
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        data-act="replace"
                        className="px-1.5"
                        disabled={saving}
                        onClick={() => onAdd(index)}
                        aria-label={`${pick.title} 바꾸기`}
                    >
                        바꾸기
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        data-act="remove"
                        className="px-1.5"
                        disabled={saving}
                        onClick={() => onRemove(index)}
                        aria-label={`${pick.title} 빼기`}
                    >
                        빼기
                    </Button>
                </div>
            )}
        </li>
    )
}

// 프로필 상단의 최애 4칸. editable이면 내 프로필로 보고 즉시 저장하며, 아니면 채워진 칸만 읽기 전용으로 보인다.
export default function ProfilePicks({ userId, editable = false }) {
    const toast = useToast()
    const [slots, setSlots] = useState(emptySlots)
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)
    const [saving, setSaving] = useState(false)
    const [editing, setEditing] = useState(false)
    const [sheetIndex, setSheetIndex] = useState(null)
    const [dialogIndex, setDialogIndex] = useState(null)
    const focusRef = useRef(null)
    const sectionRef = useRef(null)

    useEffect(() => {
        if (!userId) return undefined
        let active = true
        api.get(`/api/users/${userId}/picks`)
            .then((response) => {
                if (!active) return
                setSlots(toSlots(response.data))
                setState('ready')
            })
            .catch((error) => {
                logError('최애를 불러오지 못했습니다.', error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [userId, retryKey])

    // 눌렀던 버튼이 사라지거나 자리가 바뀌므로 저장 뒤 지정한 요소로 포커스를 옮긴다.
    useEffect(() => {
        if (!focusRef.current || saving) return
        sectionRef.current?.querySelector(focusRef.current)?.focus()
        focusRef.current = null
    }, [slots, saving])

    // 먼저 화면에 반영하고, 저장에 실패하면 이전 상태로 되돌린 뒤 알린다.
    const save = async (next, focusSelector, failSelector) => {
        const previous = slots
        setSlots(next)
        setSaving(true)
        focusRef.current = focusSelector
        try {
            const response = await api.put('/api/users/me/picks', toBody(next))
            setSlots(toSlots(response.data))
            return true
        } catch (error) {
            logError('최애를 저장하지 못했습니다.', error)
            setSlots(previous)
            focusRef.current = failSelector
            toast('최애를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
            return false
        } finally {
            setSaving(false)
        }
    }

    const handlePick = (item) => {
        const index = dialogIndex
        setDialogIndex(null)
        const next = [...slots]
        next[index] = { type: item.type, itunesId: item.itunesId, title: item.title, artist: item.sub, imageUrl: item.cover }
        save(next, `[data-slot="${index}"] a`, `[data-slot="${index}"] [data-act="${slots[index] ? 'replace' : 'add'}"]`)
    }

    const handleMove = (index, step) => {
        const target = index + step
        const next = [...slots]
        ;[next[index], next[target]] = [next[target], next[index]]
        save(next, `[data-slot="${target}"] [data-act="${step < 0 ? 'back' : 'forward'}"]`, `[data-slot="${index}"] [data-act="${step < 0 ? 'back' : 'forward'}"]`)
    }

    const handleRemove = (index) => {
        const previous = slots
        const next = [...slots]
        next[index] = null
        if (next.every((pick) => !pick)) setEditing(false)
        save(next, `[data-slot="${index}"] [data-act="add"]`, `[data-slot="${index}"] [data-act="remove"]`).then((ok) => {
            if (!ok) return
            toast('최애에서 뺐습니다.', {
                action: {
                    label: '되돌리기',
                    onClick: () => save(previous, `[data-slot="${index}"] a`, `[data-slot="${index}"] [data-act="add"]`),
                },
            })
        })
    }

    const filled = slots.filter(Boolean)
    if (!editable && (state !== 'ready' || filled.length === 0)) return null

    const takenKeys = new Set(filled.map((pick) => `${pick.type}:${pick.itunesId}`))
    // 편집 들어가기·끝내기 동작 이름이 상태를 알리므로 aria-pressed는 쓰지 않음. 상태 이중 낭독 방지
    const editToggle = editable && state === 'ready' && filled.length > 0 ? (
        <Button
            variant="ghost"
            size="sm"
            onClick={() => {
                setSheetIndex(null)
                setEditing((prev) => !prev)
            }}
            className={`px-2 text-sm ${editing ? 'text-mb-accent-text' : ''}`}
        >
            {editing ? (
                <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    완료
                </>
            ) : (
                <>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    편집
                </>
            )}
        </Button>
    ) : null

    const sheetPick = sheetIndex !== null ? slots[sheetIndex] : null
    const sheetActions = sheetPick ? [
        { key: 'back', label: '앞으로 옮기기', disabled: saving || sheetIndex === 0, onClick: () => handleMove(sheetIndex, -1) },
        { key: 'forward', label: '뒤로 옮기기', disabled: saving || sheetIndex === SLOT_COUNT - 1, onClick: () => handleMove(sheetIndex, 1) },
        { key: 'replace', label: '다른 곡·앨범으로 바꾸기', disabled: saving, onClick: () => setDialogIndex(sheetIndex) },
        { key: 'remove', label: '최애에서 빼기', danger: true, disabled: saving, onClick: () => handleRemove(sheetIndex) },
    ] : []

    return (
        <section ref={sectionRef} className="mt-6" aria-busy={state === 'loading'}>
            <SectionHeader title="최애" action={editToggle} />
            {state === 'loading' && (
                <div className={GRID}>
                    {Array.from({ length: SLOT_COUNT }, (_, i) => (
                        <Skeleton key={i} height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
                    ))}
                </div>
            )}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>최애를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={() => { setState('loading'); setRetryKey((key) => key + 1) }}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && (
                <ol className={GRID}>
                    {editable
                        ? slots.map((pick, index) => (
                            <EditableSlot
                                key={index}
                                pick={pick}
                                index={index}
                                editing={editing}
                                saving={saving}
                                onAdd={setDialogIndex}
                                onMove={handleMove}
                                onRemove={handleRemove}
                                onMobileAction={setSheetIndex}
                            />
                        ))
                        : filled.map((pick) => (
                            <li key={`${pick.type}:${pick.itunesId}`} className="min-w-0">
                                <PickCover pick={pick} slot={slots.indexOf(pick) + 1} />
                            </li>
                        ))}
                </ol>
            )}
            {sheetPick && (
                <ActionSheet
                    title={sheetPick.title}
                    sub={[TYPE_LABEL[sheetPick.type], sheetPick.artist].filter(Boolean).join(' · ')}
                    cover={sheetPick.imageUrl?.replace('100x100', '200x200')}
                    items={sheetActions}
                    onClose={() => setSheetIndex(null)}
                />
            )}
            {dialogIndex !== null && (
                <PickDialog title={`${dialogIndex + 1}번 칸에 넣기`} hint="최애로 걸 앨범이나 곡 이름을 입력하세요" takenKeys={takenKeys} onPick={handlePick} onClose={() => setDialogIndex(null)} />
            )}
        </section>
    )
}
