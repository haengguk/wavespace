import { EyeOff, Flag, Megaphone, MegaphoneOff, Pencil, Trash2 } from 'lucide-react'

// 글 하나의 ··· 메뉴(OverflowMenu). 작성자는 수정·삭제, 다른 회원은 신고.
// 관리자는 남의 글에 숨기기(HideDialog)가 함께 나옴.
// 관리자가 쓴 커뮤니티 글은 onNotice를 넘기면 공지 올리기·내리기가 함께 나옴.
// 신고 API는 로그인해야 쓸 수 있어 로그인 전에는 빈 목록이고 단추도 그려지지 않음
export function contentMenuItems({ user, isOwner, notice = false, onEdit, onNotice, onDelete, onReport, onHide }) {
    if (isOwner) {
        return [
            { key: 'edit', label: '수정', icon: Pencil, onSelect: onEdit },
            ...(onNotice && user?.role === 'ADMIN'
                ? [{ key: 'notice', label: notice ? '공지 내리기' : '공지로 올리기', icon: notice ? MegaphoneOff : Megaphone, onSelect: onNotice }]
                : []),
            { key: 'delete', label: '삭제', icon: Trash2, danger: true, onSelect: onDelete },
        ]
    }
    if (!user) return []
    return [
        { key: 'report', label: '신고', icon: Flag, onSelect: onReport },
        ...(user.role === 'ADMIN' ? [{ key: 'hide', label: '숨기기', icon: EyeOff, danger: true, onSelect: onHide }] : []),
    ]
}
