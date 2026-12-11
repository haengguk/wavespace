import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, FileText, Repeat, Star, Trash2 } from 'lucide-react'
import { deleteListen } from '../../api/listens'
import { useToast } from '../../context/toastState'
import { usePagedList } from '../../hooks/usePagedList'
import { formatListenDate, listenDayParts, listenMonthLabel } from '../../utils/listenDate'
import { targetPath, targetSub } from '../../utils/listenTarget'
import { logError } from '../../utils/logError'
import { formatAverage, formatRating } from '../../utils/rating'
import { Button, CoverArt, EmptyState, ErrorNotice, OverflowMenu } from '../ui'
import { ROW_LINE, ROW_LINK } from '../ui/rowClass'
import { DeleteConfirm } from '../content/OwnerActions'
import ListenDialog from '../listens/ListenDialog'
import { RowTabSkeleton } from './ProfileSkeletons'

const PAGE_SIZE = 30

// 날짜 | 커버 | 제목·아티스트 | 별점·다시 들음·리뷰 | 메뉴(내 기록만). 휴대폰은 별점 줄을 제목 아래로
const GRID = 'grid items-center gap-x-3 py-2.5 sm:gap-x-4'
const GRID_MINE = `${GRID} grid-cols-[2.5rem_3.25rem_minmax(0,1fr)_auto] sm:grid-cols-[3rem_3.25rem_minmax(0,1fr)_auto_auto]`
const GRID_READ = `${GRID} grid-cols-[2.5rem_3.25rem_minmax(0,1fr)] sm:grid-cols-[3rem_3.25rem_minmax(0,1fr)_auto]`

// 월 머리글 단위로 묶고 기록 수·다시 들음·평균 별점 요약 계산
function groupByMonth(items) {
    const groups = []
    items.forEach((entry) => {
        const label = listenMonthLabel(entry.listenedOn)
        const last = groups[groups.length - 1]
        if (last && last.label === label) {
            last.entries.push(entry)
        } else {
            groups.push({ label, entries: [entry] })
        }
    })
    return groups.map((group) => {
        const relistens = group.entries.filter((entry) => entry.relisten).length
        const rated = group.entries.filter((entry) => entry.rating != null)
        const average = rated.length > 0
            ? rated.reduce((sum, entry) => sum + Number(entry.rating), 0) / rated.length
            : null
        return { ...group, count: group.entries.length, relistens, average }
    })
}

// continued: 앞줄과 같은 날이라 날짜와 사이의 선을 비움
function DiaryRow({ entry, mine, continued, confirming, deleting, error, onEdit, onRequestDelete, onConfirmDelete, onCancelDelete }) {
    const menuButtonRef = useRef(null)
    const { target } = entry
    const { day, weekday } = listenDayParts(entry.listenedOn)
    const hasRating = entry.rating != null
    const hasMeta = hasRating || entry.relisten || entry.hasReviewText
    const tall = hasMeta ? 'row-span-2 sm:row-span-1' : ''

    return (
        <li className={`${ROW_LINE} ${continued ? 'before:hidden' : ''} ${mine ? GRID_MINE : GRID_READ}`}>
            <time dateTime={entry.listenedOn} aria-label={formatListenDate(entry.listenedOn)} className={`block leading-tight tabular-nums ${tall}`}>
                {!continued && (
                    <>
                        <span className="block text-lead font-semibold text-mb-text" aria-hidden="true">{day}</span>
                        <span className="block text-sm text-mb-text-2" aria-hidden="true">{weekday}</span>
                    </>
                )}
            </time>

            <CoverArt src={target.imageUrl} alt="" size={52} className={tall} />

            <div className={`min-w-0 ${hasMeta ? 'self-end sm:self-center' : ''}`}>
                <Link to={targetPath(target)} className={`block truncate font-semibold leading-snug text-mb-text ${ROW_LINK}`}>{target.title}</Link>
                <p className="truncate text-sm text-mb-text-2">{targetSub(target)}</p>
            </div>

            {hasMeta && (
                <div className="col-start-3 mt-1 flex items-center gap-3 self-start sm:col-start-4 sm:row-start-1 sm:mt-0 sm:self-center">
                    {hasRating && (
                        <span className="inline-flex items-center gap-1 text-sm text-mb-text">
                            <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                            <span className="sr-only">별점 </span>
                            <b className="font-semibold tabular-nums">{formatRating(entry.rating)}</b>
                        </span>
                    )}
                    {entry.relisten && (
                        <span role="img" aria-label="다시 들음" title="다시 들음" className="relative z-10 inline-flex text-mb-text-2">
                            <Repeat className="h-4 w-4" aria-hidden="true" />
                        </span>
                    )}
                    {entry.hasReviewText && entry.reviewId && (
                        <Link
                            to={`/reviews/${entry.reviewId}`}
                            aria-label={`${target.title} 리뷰 보기`}
                            title="리뷰 보기"
                            className="relative z-10 inline-flex h-5 w-5 items-center justify-center rounded text-mb-text-2 before:absolute before:-inset-3 before:content-[''] hover:text-mb-text"
                        >
                            <FileText className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    )}
                </div>
            )}

            {mine && (
                <OverflowMenu
                    buttonRef={menuButtonRef}
                    items={[
                        { key: 'edit', label: '날짜 바꾸기', icon: CalendarDays, onSelect: onEdit },
                        { key: 'delete', label: '삭제', icon: Trash2, danger: true, onSelect: onRequestDelete },
                    ]}
                    // 열린 메뉴가 아랫줄의 단추에 가리지 않게
                    className={`z-10 col-start-4 row-start-1 -mr-2 has-[[aria-expanded=true]]:z-20 sm:col-start-5 ${tall}`}
                />
            )}

            {confirming && (
                <DeleteConfirm
                    itemLabel="이 기록"
                    loading={deleting}
                    onConfirm={onConfirmDelete}
                    onCancel={onCancelDelete}
                    returnFocusRef={menuButtonRef}
                    className="relative z-10 col-start-3 col-end-[-1] flex flex-wrap items-center gap-x-2 gap-y-1"
                />
            )}
            {error && <ErrorNotice className="relative z-10 col-start-3 col-end-[-1]">{error}</ErrorNotice>}
        </li>
    )
}

// 들은 기록 목록. mine이면 날짜 바꾸기·삭제를 보여 주고, 삭제하면 onRemoved를 부름
export default function DiaryTab({ userId, mine = false, onRemoved }) {
    const diary = usePagedList(`/api/users/${userId}/listens`, PAGE_SIZE)
    const toast = useToast()
    const [editing, setEditing] = useState(null)
    const [confirmId, setConfirmId] = useState(null)
    const [deletingId, setDeletingId] = useState(null)
    const [rowError, setRowError] = useState({ id: null, message: '' })
    const pendingToastRef = useRef('')

    const handleDelete = async (entry) => {
        setDeletingId(entry.id)
        setRowError({ id: null, message: '' })
        try {
            await deleteListen(entry.id)
            diary.mutate((items) => items.filter((item) => item.id !== entry.id))
            setConfirmId(null)
            toast('들은 기록을 삭제했습니다.')
            onRemoved?.()
        } catch (error) {
            logError('들은 기록을 삭제하지 못했습니다.', error)
            setRowError({ id: entry.id, message: error.response?.data?.message || '기록을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
            setConfirmId(null)
        } finally {
            setDeletingId(null)
        }
    }

    const initialLoading = diary.loading && diary.items.length === 0
    const initialFailure = diary.error && diary.items.length === 0

    if (initialLoading) {
        return <RowTabSkeleton cover />
    }

    if (initialFailure) {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>들은 기록을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={diary.reload}>다시 불러오기</Button>
            </div>
        )
    }

    if (diary.items.length === 0) {
        return mine ? (
            <EmptyState title="아직 들은 기록이 없습니다" description="곡이나 앨범을 들은 날에 맞춰 남겨 보세요." actionLabel="음악 찾기" actionTo="/songs" />
        ) : (
            <EmptyState title="아직 들은 기록이 없습니다" />
        )
    }

    return (
        <div>
            {groupByMonth(diary.items).map((group) => (
                <section key={group.label} className="mt-8 first:mt-0" aria-label={group.label}>
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <h3 className="text-sm font-semibold text-mb-text-2">{group.label}</h3>
                        <p className="flex items-center gap-2 text-sm tabular-nums text-mb-text-2">
                            <span>{group.count}건</span>
                            {group.relistens > 0 && (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <span>다시 들음 {group.relistens}</span>
                                </>
                            )}
                            {group.average != null && (
                                <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5">
                                        평균 <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                                        <b className="font-semibold text-mb-text">{formatAverage(group.average)}</b>
                                    </span>
                                </>
                            )}
                        </p>
                    </div>
                    <ul>
                        {group.entries.map((entry, index) => (
                            <DiaryRow
                                key={entry.id}
                                entry={entry}
                                continued={group.entries[index - 1]?.listenedOn === entry.listenedOn}
                                mine={mine}
                                confirming={confirmId === entry.id}
                                deleting={deletingId === entry.id}
                                error={rowError.id === entry.id ? rowError.message : ''}
                                onEdit={() => setEditing(entry)}
                                onRequestDelete={() => setConfirmId(entry.id)}
                                onConfirmDelete={() => handleDelete(entry)}
                                onCancelDelete={() => setConfirmId(null)}
                            />
                        ))}
                    </ul>
                </section>
            ))}

            {diary.error && (
                <div className="mt-4 flex items-center gap-2">
                    <ErrorNotice>목록을 더 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={diary.loadMore}>다시 불러오기</Button>
                </div>
            )}
            {!diary.last && !diary.error && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" loading={diary.loading} onClick={diary.loadMore}>더 보기</Button>
                </div>
            )}

            {editing && (
                <ListenDialog
                    type={editing.target.type}
                    itunesId={editing.target.itunesId}
                    targetTitle={editing.target.title}
                    listen={editing}
                    onSaved={() => {
                        pendingToastRef.current = '들은 날을 바꿨습니다.'
                        diary.reload()
                    }}
                    onClose={() => {
                        setEditing(null)
                        // 모달이 닫힌 뒤에 띄워야 배경막 아래에 가려지지 않음
                        if (pendingToastRef.current) {
                            toast(pendingToastRef.current)
                            pendingToastRef.current = ''
                        }
                    }}
                />
            )}
        </div>
    )
}
