import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import { coverAt } from '../../utils/coverUrl'
import { targetSub } from '../../utils/listenTarget'
import { logError } from '../../utils/logError'
import { ActionSheet, Button, CoverArt, ErrorNotice, SectionHeader, Skeleton } from '../ui'
import PickDialog from './PickDialog'
import { PROFILE_PICKS_GRID } from './profileLayout'
import { SLOT_COUNT, toSlots } from './useProfilePicks'

const GRID = PROFILE_PICKS_GRID
const TYPE_LABEL = { SONG: '곡', ALBUM: '앨범' }
const PICKS_NOTE = '인생 곡과 앨범을 네 개까지 골라 주세요. 첫 번째 커버 색으로 프로필이 물듭니다.'
const ADD_BUTTON = '[data-act="add"]'

const toBody = (slots) => slots
    .map((pick, index) => (pick ? { position: index + 1, type: pick.type, itunesId: Number(pick.itunesId) } : null))
    .filter(Boolean)

const pickPath = (pick) => (pick.type === 'ALBUM' ? `/albums/${pick.itunesId}` : `/songs/${pick.itunesId}`)

function PickCover({ pick, slot, onMobileEdit }) {
    const cover = (
        <div className="mb-cover-lift relative">
            <CoverArt src={coverAt(pick.imageUrl, 300)} alt="" className="w-full" />
            {onMobileEdit && (
                <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white sm:hidden">
                    <Pencil className="h-4 w-4" />
                </span>
            )}
        </div>
    )
    const meta = (
        <>
            <p className="mt-2 line-clamp-2 text-body font-semibold leading-snug text-mb-text">{pick.title}</p>
            <p className="line-clamp-2 text-sm text-mb-text-2">{targetSub(pick)}</p>
        </>
    )
    return (
        <>
            {onMobileEdit && (
                <button
                    type="button"
                    data-act="sheet"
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
                    className="mb-tap flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-[10px] bg-mb-surface-2 text-mb-text-2 hover:text-mb-text disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Plus className="h-6 w-6" aria-hidden="true" />
                    <span className="text-title font-semibold">추가</span>
                </button>
            </li>
        )
    }
    // 제목이 두 줄인 칸이 있어도 같은 줄 칸끼리 편집 단추 줄 높이가 맞도록 칸 맨 아래에 붙임.
    // 단추는 왼쪽에 모아 단추 사이가 칸 사이(16px)보다 좁게. 양 끝 정렬이면 '빼기'가 옆 칸의 '‹'와 한 묶음처럼 보임
    return (
        <li className="flex min-w-0 flex-col" data-slot={index}>
            <PickCover pick={pick} slot={slot} onMobileEdit={editing ? () => onMobileAction(index) : undefined} />
            {editing && (
                <div className="mb-fade-in -ml-1 mt-auto hidden flex-wrap items-center gap-x-2 pt-1.5 sm:flex">
                    <span className="inline-flex">
                        <Button
                            variant="ghost"
                            size="sm"
                            data-act="back"
                            className="!px-1"
                            disabled={saving || index === 0}
                            onClick={() => onMove(index, -1)}
                            aria-label={`${pick.title} 앞으로 옮기기`}
                        >
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            data-act="forward"
                            className="!px-1"
                            disabled={saving || index === SLOT_COUNT - 1}
                            onClick={() => onMove(index, 1)}
                            aria-label={`${pick.title} 뒤로 옮기기`}
                        >
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                    </span>
                    <span className="inline-flex">
                        <Button
                            variant="ghost"
                            size="sm"
                            data-act="replace"
                            className="!px-1 !text-sm"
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
                            className="!px-1 !text-sm"
                            disabled={saving}
                            onClick={() => onRemove(index)}
                            aria-label={`${pick.title} 빼기`}
                        >
                            빼기
                        </Button>
                    </span>
                </div>
            )}
        </li>
    )
}

// 프로필의 최애 4칸. picks는 useProfilePicks 결과. editable이면 내 프로필로 보고 즉시 저장, 아니면 채워진 칸만 읽기 전용
export default function ProfilePicks({ picks, editable = false }) {
    const toast = useToast()
    const { slots, setSlots, state, retry } = picks
    const [saving, setSaving] = useState(false)
    const [editing, setEditing] = useState(false)
    const [sheetIndex, setSheetIndex] = useState(null)
    const [dialogIndex, setDialogIndex] = useState(null)
    const focusRef = useRef(null)
    const sectionRef = useRef(null)

    // 눌렀던 버튼이 사라지거나 자리가 바뀌므로 저장 뒤 지정한 요소로 포커스 이동. 폭에 따라 숨은 단추는 포커스를 받지 않아 보이는 쪽에만 감.
    // 네 칸이 모두 비면 칸 대신 안내 타일의 추가 단추로
    useEffect(() => {
        if (!focusRef.current || saving) return
        const targets = sectionRef.current.querySelectorAll(focusRef.current)
        targets.forEach((target) => target.focus())
        if (targets.length === 0) sectionRef.current.querySelector(ADD_BUTTON)?.focus()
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
        // 시트가 닫힘 알림 전에 사라져 되돌리거나 저장에 실패하면 다시 열리던 것 방지
        setSheetIndex(null)
        save(next, `[data-slot="${index}"] [data-act="add"]`, `[data-slot="${index}"] :is([data-act="sheet"], [data-act="remove"])`).then((ok) => {
            if (!ok) return
            if (next.every((pick) => !pick)) setEditing(false)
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
            className={`-my-1 !text-sm ${editing ? 'text-mb-accent-text' : ''}`}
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
        <section ref={sectionRef} aria-label="최애" aria-busy={state === 'loading'}>
            <SectionHeader title="최애" action={editToggle} />
            {state === 'loading' && (
                <div className={GRID}>
                    {Array.from({ length: SLOT_COUNT }, (_, i) => (
                        <Skeleton key={i} height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />
                    ))}
                </div>
            )}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>최애를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && editable && filled.length > 0 && filled.length < SLOT_COUNT && (
                <p className="-mt-2 mb-4 break-keep text-sm text-mb-text-2">{PICKS_NOTE}</p>
            )}
            {state === 'ready' && filled.length === 0 && (
                <div className="mb-tile flex flex-col items-center px-4 py-10 text-center">
                    <p className="max-w-[26rem] break-keep text-balance text-mb-text">{PICKS_NOTE}</p>
                    <Button data-act="add" className="mt-4" disabled={saving} onClick={() => setDialogIndex(0)}>최애 추가</Button>
                </div>
            )}
            {state === 'ready' && filled.length > 0 && (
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
                    sub={targetSub(sheetPick)}
                    cover={coverAt(sheetPick.imageUrl, 200)}
                    items={sheetActions}
                    onClose={() => setSheetIndex(null)}
                />
            )}
            {dialogIndex !== null && (
                <PickDialog title={`${dialogIndex + 1}번째 최애 ${slots[dialogIndex] ? '바꾸기' : '추가'}`} hint="최애에 추가할 곡이나 앨범을 찾아 주세요" takenKeys={takenKeys} onPick={handlePick} onClose={() => setDialogIndex(null)} />
            )}
        </section>
    )
}
