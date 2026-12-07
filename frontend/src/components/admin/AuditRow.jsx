import { Link } from 'react-router-dom'
import AdminBadge from './AdminBadge'
import { auditNotes, auditSentence } from './auditLabels'
import { formatDateTime } from '../../utils/formatDate'

const LINK = 'font-semibold text-mb-text underline decoration-mb-border underline-offset-4 hover:decoration-mb-text'

const timeOf = (value) => String(value).slice(11, 16)

function Piece({ piece }) {
    if (piece.user) {
        return <Link to={`/admin/users/${piece.user.id}`} className={LINK}>{piece.user.username}</Link>
    }
    if (piece.target) {
        const { target } = piece
        // 숨김·삭제된 대상도 서버가 경로를 남겨 원문 자리로 이어 둠. 상태는 행 끝 배지가 알림
        return target.path
            ? <Link to={target.path} className={LINK}>{piece.label}</Link>
            : <span className="font-semibold">{piece.label}</span>
    }
    return piece.text
}

// 관리 기록 한 줄. 시각 · 관리자 · 문장 · 보조 줄(미리보기·사유·메모)
// showDate는 날짜 묶음 밖(회원 상세)에서 쓸 때 시각 대신 날짜·시각을 보임
export default function AuditRow({ item, showDate = false }) {
    const pieces = auditSentence(item)
    const notes = auditNotes(item)
    // 숨김 처리는 문장이 이미 말하므로 기각 뒤 작성자가 지운 경우만 표시
    const deletedTarget = item.target?.deleted && item.action === 'REPORT_DISMISS'

    return (
        <li className={`grid gap-x-4 gap-y-1 px-4 py-3.5 md:px-5 ${showDate ? 'grid-cols-1 sm:grid-cols-[8.5rem_minmax(0,1fr)]' : 'grid-cols-[3rem_minmax(0,1fr)]'}`}>
            <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)} className="pt-px text-sm tabular-nums text-mb-text-2">
                {showDate ? formatDateTime(item.createdAt) : timeOf(item.createdAt)}
            </time>
            <div className="min-w-0">
                <p className="text-body leading-relaxed text-mb-text">
                    {item.admin && <><span className="font-semibold">{item.admin.username}</span> 님이 </>}
                    {pieces.map((piece, index) => <Piece key={index} piece={piece} />)}
                    {deletedTarget && <AdminBadge className="ml-2 align-middle">삭제됨</AdminBadge>}
                </p>
                {notes.map((line) => (
                    <p key={line} className="mt-0.5 break-words text-sm text-mb-text-2">{line}</p>
                ))}
            </div>
        </li>
    )
}
