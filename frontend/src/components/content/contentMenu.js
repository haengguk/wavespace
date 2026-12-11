import { Flag, Pencil, Trash2 } from 'lucide-react'

// 글 하나의 ··· 메뉴(OverflowMenu). 작성자는 수정·삭제, 다른 회원은 신고.
// 신고 API는 로그인해야 쓸 수 있어 로그인 전에는 빈 목록이고 단추도 그려지지 않음
export function contentMenuItems({ user, isOwner, onEdit, onDelete, onReport }) {
    if (isOwner) {
        return [
            { key: 'edit', label: '수정', icon: Pencil, onSelect: onEdit },
            { key: 'delete', label: '삭제', icon: Trash2, danger: true, onSelect: onDelete },
        ]
    }
    return user ? [{ key: 'report', label: '신고', icon: Flag, onSelect: onReport }] : []
}
