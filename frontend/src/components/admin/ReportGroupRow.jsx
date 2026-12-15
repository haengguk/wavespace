import { useId } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import ReportActionPanel from './ReportActionPanel'
import {
    ACTION_LABEL,
    REASON_LABEL,
    TARGET_TYPE_LABEL,
    isIndefinite,
    summarizeReasons,
} from './reportLabels'

const BADGE = 'inline-flex h-7 items-center rounded-md bg-mb-surface-2 px-2 text-sm font-semibold text-mb-text-2'

function suspensionText(until, now) {
    if (!until || new Date(until).getTime() <= now) return ''
    return isIndefinite(until) ? '무기한 정지 중' : `${formatDateTime(until)}까지 정지`
}

function Time({ value, now }) {
    return <time dateTime={value} title={formatDateTime(value)}>{formatRelativeTime(value, now)}</time>
}

// 대상 하나에 모인 신고 묶음. 접혀 있으면 요약, 펼치면 원문 맥락·신고 상세·처리 도구(접수) 또는 처리 기록(처리됨)
export default function ReportGroupRow({ group, rowKey, now, expanded, onToggle, onHandled, leaving }) {
    const panelId = useId()
    const { target, handling } = group
    const author = target.author
    const suspension = suspensionText(author?.suspendedUntil, now)
    const received = group.status === 'RECEIVED'
    const timeLabel = received ? '첫 신고' : '처리'
    const timeValue = received ? group.firstReportedAt : handling?.handledAt
    const hasSource = !target.deleted && Boolean(target.path)

    return (
        <li className="mb-exit" data-leaving={leaving || undefined}>
            <div className="min-h-0 overflow-hidden">
                {/* 원문 링크는 펼침 버튼 안에 둘 수 없어(대화형 요소 중첩) 버튼 옆 형제로 겹쳐 배치 */}
                <div className="relative">
                <button
                    type="button"
                    onClick={onToggle}
                    data-row-key={rowKey}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    className="flex w-full gap-3 px-4 py-4 text-left transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] md:px-5"
                >
                    <div className={`min-w-0 flex-1 ${hasSource ? 'pr-11' : ''}`}>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={BADGE}>{TARGET_TYPE_LABEL[group.targetType] ?? group.targetType}</span>
                            {!received && handling && (
                                <span className={BADGE}>{ACTION_LABEL[handling.action] ?? handling.action}</span>
                            )}
                            {received && target.deleted && <span className={BADGE}>이미 삭제됨</span>}
                            <span className="min-w-0 truncate text-title font-semibold text-mb-text">
                                {author?.username ?? '알 수 없는 작성자'}
                            </span>
                            {suspension && <span className="text-sm font-semibold text-mb-danger">{suspension}</span>}
                        </div>
                        {target.title && (
                            <p className="mt-1.5 truncate text-title font-semibold text-mb-text">{target.title}</p>
                        )}
                        <p className={`mt-1 line-clamp-2 text-body leading-relaxed ${target.preview ? 'text-mb-text' : 'text-mb-text-2'}`}>
                            {target.preview || '본문 없음'}
                        </p>
                        <p className="mt-2 text-sm text-mb-text-2">
                            <span className="font-semibold text-mb-text">신고 {group.reportCount}건</span>
                            {' · '}{summarizeReasons(group.reasons)}
                            {timeValue && <>{' · '}{timeLabel} <Time value={timeValue} now={now} /></>}
                        </p>
                    </div>
                    <ChevronDown
                        className="mb-chevron-flip mt-1 h-5 w-5 shrink-0 text-mb-text-2"
                        data-flipped={expanded ? '' : undefined}
                        aria-hidden="true"
                    />
                </button>
                {hasSource && (
                    <Link
                        to={target.path}
                        target="_blank"
                        rel="noopener"
                        aria-label="원문 보기 (새 탭)"
                        title="원문 보기"
                        className="absolute right-12 top-2.5 flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 transition-colors hover:bg-mb-surface-2 hover:text-mb-accent-text focus-visible:outline-offset-[-2px] md:right-[52px]"
                    >
                        <ExternalLink className="h-[18px] w-[18px]" aria-hidden="true" />
                    </Link>
                )}
                </div>

                <div id={panelId} className="mb-reveal" data-open={expanded || undefined} inert={!expanded}>
                    <div className="min-h-0 overflow-hidden">
                        <div className="border-t border-mb-border px-4 pb-5 pt-4 md:px-5">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                                {!hasSource ? (
                                    <span className="text-mb-text-2">원문이 삭제되어 열 수 없습니다</span>
                                ) : (
                                    <Link
                                        to={target.path}
                                        target="_blank"
                                        rel="noopener"
                                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-mb-accent-text underline-offset-4 hover:underline"
                                    >
                                        원문 보기
                                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                        <span className="sr-only">(새 탭)</span>
                                    </Link>
                                )}
                                {author && (
                                    <Link
                                        to={`/users/${author.id}`}
                                        target="_blank"
                                        rel="noopener"
                                        className="inline-flex min-h-11 items-center gap-1.5 text-mb-text-2 underline underline-offset-4 hover:text-mb-text"
                                    >
                                        작성자 프로필
                                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                                        <span className="sr-only">(새 탭)</span>
                                    </Link>
                                )}
                            </div>

                            <h2 className="mt-3 text-title font-semibold text-mb-text">신고 내용</h2>
                            <ul className="mt-2 divide-y divide-mb-border rounded-lg bg-mb-surface-2">
                                {group.reports.map((report, index) => (
                                    <li key={`${report.reporter?.id ?? 'x'}-${index}`} className="px-3 py-2.5">
                                        <p className="flex flex-wrap items-center gap-x-2 text-sm">
                                            <span className="font-semibold text-mb-text">{REASON_LABEL[report.reason] ?? report.reason}</span>
                                            <span className="text-mb-text-2">{report.reporter?.username ?? '알 수 없는 사용자'}</span>
                                            <span className="text-mb-text-2"><Time value={report.createdAt} now={now} /></span>
                                        </p>
                                        {report.details && (
                                            <p className="mt-1 whitespace-pre-line break-words text-body leading-relaxed text-mb-text">{report.details}</p>
                                        )}
                                    </li>
                                ))}
                            </ul>

                            {received ? (
                                <ReportActionPanel group={group} onHandled={onHandled} />
                            ) : (
                                handling && (
                                    <>
                                        <h2 className="mt-6 text-title font-semibold text-mb-text">처리 기록</h2>
                                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                                            <dt className="text-mb-text-2">조치</dt>
                                            <dd className="text-mb-text">{ACTION_LABEL[handling.action] ?? handling.action}</dd>
                                            <dt className="text-mb-text-2">처리자</dt>
                                            <dd className="text-mb-text">{handling.handledBy?.username ?? '알 수 없음'}</dd>
                                            <dt className="text-mb-text-2">처리 시각</dt>
                                            <dd className="text-mb-text">{formatDateTime(handling.handledAt)}</dd>
                                            <dt className="text-mb-text-2">메모</dt>
                                            <dd className="whitespace-pre-line break-words text-mb-text">{handling.note || '없음'}</dd>
                                        </dl>
                                    </>
                                )
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </li>
    )
}
