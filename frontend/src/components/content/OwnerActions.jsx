import { useEffect, useId, useRef } from 'react'
import { withObjectParticle } from '../../utils/korean'
import { Button } from '../ui'

// 삭제 확인 줄. 질문을 단추 묶음의 이름으로 연결해 '취소'에 초점이 가도 무엇을 묻는지 함께 읽힘.
// question을 넘기면 itemLabel로 만든 질문 대신 씀.
// 닫히며 초점을 잃으면(눌렀던 단추가 사라져 body로 떨어짐) returnFocusRef 단추로 복귀. 다른 곳으로 옮긴 초점은 그대로
export function DeleteConfirm({ itemLabel, question, loading, onConfirm, onCancel, returnFocusRef, className = 'inline-flex flex-wrap items-center gap-x-2 gap-y-1' }) {
    const questionId = useId()

    useEffect(() => () => {
        const active = document.activeElement
        if (active && active !== document.body) return
        returnFocusRef?.current?.focus()
    }, [returnFocusRef])

    return (
        <span role="group" aria-labelledby={questionId} className={className}>
            <span id={questionId} className="text-sm text-mb-text">{question ?? `${withObjectParticle(itemLabel)} 삭제하시겠습니까?`}</span>
            <span className="inline-flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="sm" className="!text-mb-danger" onClick={onConfirm} loading={loading}>
                    삭제
                </Button>
                <Button variant="ghost" size="sm" onClick={onCancel} disabled={loading} autoFocus>
                    취소
                </Button>
            </span>
        </span>
    )
}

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
    const deleteRef = useRef(null)

    if (confirming) {
        return (
            <DeleteConfirm
                itemLabel={itemLabel}
                loading={loading}
                onConfirm={onConfirmDelete}
                onCancel={onCancelDelete}
                returnFocusRef={deleteRef}
            />
        )
    }

    return (
        <span className="inline-flex items-center gap-1">
            {!hideEdit && <Button variant="ghost" size="sm" onClick={onEdit}>{editLabel}</Button>}
            <Button ref={deleteRef} variant="ghost" size="sm" onClick={onRequestDelete}>삭제</Button>
        </span>
    )
}
