import { JOB_LABELS } from '../../utils/adminStats'
import { isIndefinite, summarizeReasons, targetNoun, withObjectParticle } from './reportLabels'

// 관리 기록 화면의 조치 종류 선택지. 빈 값은 전체
export const AUDIT_ACTION_OPTIONS = [
    { value: '', label: '전체' },
    { value: 'REPORT_HIDE', label: '신고 숨김' },
    { value: 'REPORT_DISMISS', label: '신고 기각' },
    { value: 'CONTENT_HIDE', label: '직접 숨김' },
    { value: 'USER_SUSPEND', label: '정지' },
    { value: 'USER_SUSPENSION_LIFT', label: '정지 해제' },
    { value: 'USER_SESSIONS_REVOKE', label: '로그아웃' },
    { value: 'USER_AVATAR_REMOVE', label: '사진 삭제' },
    { value: 'JOB_RUN', label: '작업 실행' },
    { value: 'ARTIST_MEDIA_SET', label: '아티스트 사진 지정' },
    { value: 'ARTIST_MEDIA_RELEASE', label: '아티스트 사진 잠금 해제' },
]

export const auditActionLabel = (value) => AUDIT_ACTION_OPTIONS.find((option) => option.value === value)?.label ?? '전체'

const suspendPeriod = (details) => {
    if (details?.days == null || isIndefinite(details?.until)) return '무기한'
    return `${details.days}일`
}

// 문장을 조각 배열로. { text } 는 그냥 글자, { user } 는 회원 링크, { target } 은 대상 링크
// 문장은 action·details로 화면에서 만듦(서버는 원자료만 보냄)
export function auditSentence(item) {
    const details = item.details ?? {}
    const subject = item.subjectUser ? { user: item.subjectUser } : { text: '알 수 없는 회원' }
    const noun = item.target ? targetNoun(item.target.type) : '콘텐츠'

    switch (item.action) {
        case 'REPORT_HIDE':
            return [subject, { text: ' 님의 ' }, { target: item.target, label: withObjectParticle(noun) }, { text: ` 숨기고 신고 ${details.reportCount ?? 0}건을 처리했습니다` }]
        case 'REPORT_DISMISS':
            return [subject, { text: ' 님의 ' }, { target: item.target, label: noun }, { text: `에 대한 신고 ${details.reportCount ?? 0}건을 기각했습니다` }]
        case 'CONTENT_HIDE':
            return [subject, { text: ' 님의 ' }, { target: item.target, label: withObjectParticle(noun) }, { text: ' 신고 없이 숨겼습니다' }]
        case 'USER_SUSPEND':
            return [subject, { text: ` 님을 ${suspendPeriod(details)} 정지했습니다${details.viaReport ? ' (신고 처리 중)' : ''}` }]
        case 'USER_SUSPENSION_LIFT':
            return [subject, { text: ' 님의 정지를 해제했습니다' }]
        case 'USER_SESSIONS_REVOKE':
            return [subject, { text: ` 님을 모든 기기에서 로그아웃했습니다${details.revokedFamilies != null ? ` (기기 ${details.revokedFamilies}대)` : ''}` }]
        case 'USER_AVATAR_REMOVE':
            return [subject, { text: ' 님의 프로필 사진을 지웠습니다' }]
        case 'JOB_RUN': {
            const job = JOB_LABELS[details.job] ?? item.target?.label ?? '작업'
            // 서버가 작업 탭의 그 작업 자리(#작업키)를 주면 펼친 채 이어짐
            const run = item.target?.path ? { target: item.target, label: withObjectParticle(job) } : { text: withObjectParticle(job) }
            return [run, { text: ' 바로 실행했습니다' }]
        }
        case 'ARTIST_MEDIA_SET':
        case 'ARTIST_MEDIA_RELEASE': {
            const media = details.kind === 'BANNER' ? '배경 사진' : '프로필 사진'
            const name = item.target?.label ?? details.artistName ?? '아티스트'
            const artist = item.target ? { target: item.target, label: name } : { text: name }
            if (item.action === 'ARTIST_MEDIA_RELEASE') return [artist, { text: `의 ${media} 지정을 풀었습니다` }]
            const what = details.fileName && details.fileName === details.previousFile && details.focusY != null
                ? ` 초점을 ${details.focusY}%로 맞췄습니다`
                : `을 직접 지정했습니다`
            return [artist, { text: `의 ${media}${what}` }]
        }
        default:
            return [{ text: item.action }]
    }
}

// 문장 아래 보조 줄. 사유·메모는 관리자가 쓴 글이라 따옴표 없이 이름표만 붙임
export function auditNotes(item) {
    const details = item.details ?? {}
    const lines = []
    if (details.preview) lines.push(`“${details.preview}”`)
    if (details.reasons && Object.keys(details.reasons).length > 0) lines.push(`신고 사유: ${summarizeReasons(details.reasons)}`)
    if (item.note) lines.push(`${['USER_SUSPEND', 'USER_AVATAR_REMOVE'].includes(item.action) ? '사유' : '메모'}: ${item.note}`)
    if (item.action === 'USER_SUSPENSION_LIFT' && details.previousReason) lines.push(`이전 정지 사유: ${details.previousReason}`)
    return lines
}
