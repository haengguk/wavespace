import { withObjectParticle } from '../../utils/korean'
import { Button } from '../ui'

export default function OwnerActions({
    confirming,
    loading,
    onEdit,
    hideEdit = false,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
    itemLabel = '콘텐츠',
    editLabel = '수정',
}) {
    if (confirming) {
        return (
            <span className="inline-flex flex-wrap items-center gap-1">
                <span className="mr-1 text-sm text-mb-text">{withObjectParticle(itemLabel)} 삭제하시겠습니까?</span>
                <Button variant="ghost" size="sm" className="text-mb-danger hover:text-mb-danger" onClick={onConfirmDelete} loading={loading}>
                    삭제
                </Button>
                <Button variant="ghost" size="sm" onClick={onCancelDelete} disabled={loading} autoFocus>
                    취소
                </Button>
            </span>
        )
    }

    return (
        <span className="inline-flex items-center gap-1">
            {!hideEdit && <Button variant="ghost" size="sm" onClick={onEdit}>{editLabel}</Button>}
            <Button variant="ghost" size="sm" onClick={onRequestDelete}>삭제</Button>
        </span>
    )
}
