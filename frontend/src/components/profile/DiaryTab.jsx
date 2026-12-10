import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Repeat, Star } from 'lucide-react'
import { deleteListen } from '../../api/listens'
import { useToast } from '../../context/toastState'
import { usePagedList } from '../../hooks/usePagedList'
import { formatListenDate, listenDayParts, listenMonthLabel } from '../../utils/listenDate'
import { targetPath, targetTypeLabel } from '../../utils/listenTarget'
import { logError } from '../../utils/logError'
import { formatAverage, formatRating } from '../../utils/rating'
import { Button, CoverArt, EmptyState, ErrorNotice, Skeleton } from '../ui'
import OwnerActions from '../content/OwnerActions'
import ListenDialog from '../listens/ListenDialog'

const PAGE_SIZE = 30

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

function DiaryRow({ entry, mine, confirming, deleting, error, onEdit, onRequestDelete, onConfirmDelete, onCancelDelete }) {
    const { target } = entry
    const { day, weekday } = listenDayParts(entry.listenedOn)
    const path = targetPath(target)
    const hasRating = entry.rating != null
    const hasMeta = hasRating || entry.relisten || entry.hasReviewText

    return (
        <li className="grid grid-cols-[2.5rem_3rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[2.5rem_3rem_minmax(0,1fr)_auto]">
            <time dateTime={entry.listenedOn} aria-label={formatListenDate(entry.listenedOn)} className="flex flex-col items-center leading-none">
                <span className="text-stat font-bold text-mb-text" aria-hidden="true">{day}</span>
                <span className="mt-1 text-sm text-mb-text-2" aria-hidden="true">{weekday}</span>
            </time>

            <Link to={path} tabIndex={-1} aria-hidden="true" className="block rounded">
                <CoverArt src={target.imageUrl} alt="" className="h-12 w-12" />
            </Link>

            <div className="min-w-0">
                <Link to={path} className="block truncate rounded font-semibold leading-snug text-mb-text hover:underline">{target.title}</Link>
                <p className="truncate text-sm text-mb-text-2">{targetTypeLabel(target)} · {target.artist}</p>
            </div>

            {hasMeta && (
                <div className="col-start-3 flex items-center gap-3 sm:col-start-4 sm:row-start-1">
                    {hasRating && (
                        <span className="inline-flex items-center gap-1 text-sm text-mb-text">
                            <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                            <span className="sr-only">별점 </span>
                            <b className="font-semibold">{formatRating(entry.rating)}</b>
                        </span>
                    )}
                    {entry.relisten && (
                        <span role="img" aria-label="다시 들음" title="다시 들음" className="inline-flex text-mb-text-2">
                            <Repeat className="h-4 w-4" aria-hidden="true" />
                        </span>
                    )}
                    {entry.hasReviewText && entry.reviewId && (
                        <Link
                            to={`/reviews/${entry.reviewId}`}
                            aria-label={`${target.title} 리뷰 보기`}
                            title="리뷰 보기"
                            className="relative inline-flex h-5 w-5 items-center justify-center rounded text-mb-text-2 before:absolute before:-inset-3 before:content-[''] hover:text-mb-accent-text"
                        >
                            <FileText className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    )}
                </div>
            )}

            {mine && (
                <div className={`col-start-3 sm:col-end-5 ${confirming ? '' : '-ml-3'}`}>
                    <OwnerActions
                        itemLabel="이 기록"
                        editLabel="날짜 바꾸기"
                        confirming={confirming}
                        loading={deleting}
                        onEdit={onEdit}
                        onRequestDelete={onRequestDelete}
                        onConfirmDelete={onConfirmDelete}
                        onCancelDelete={onCancelDelete}
                    />
                    <ErrorNotice className="ml-3">{error}</ErrorNotice>
                </div>
            )}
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
        return (
            <div className="space-y-3" aria-busy="true">
                <Skeleton height={72} borderRadius={8} count={3} />
            </div>
        )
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
                <section key={group.label} className="mt-6 first:mt-0" aria-label={group.label}>
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <h3 className="text-base font-semibold text-mb-text">{group.label}</h3>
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
                    <ul className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                        {group.entries.map((entry) => (
                            <DiaryRow
                                key={entry.id}
                                entry={entry}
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
