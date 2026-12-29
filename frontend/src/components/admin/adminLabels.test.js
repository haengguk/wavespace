import { describe, expect, it } from 'vitest'
import { auditNotes, auditSentence } from './auditLabels'
import { formatDuration, formatElapsed, formatGaugeValue, formatRunMoment, triggerText } from './jobLabels'
import { addDays, daysBetween, formatShortDate, formatVisitDay, signupSentence, suspensionUntilText, visitSeries } from './userLabels'

const text = (pieces) => pieces.map((piece) => piece.text ?? piece.label ?? piece.user?.username).join('')
const someone = { id: 7, username: 'someone' }

describe('auditSentence', () => {
    it('정지는 기간을, 무기한은 9999년 날짜로 알아봄', () => {
        expect(text(auditSentence({ action: 'USER_SUSPEND', subjectUser: someone, details: { days: 7, until: '2026-12-10T10:00:00' } })))
            .toBe('someone 님을 7일 정지했습니다')
        expect(text(auditSentence({ action: 'USER_SUSPEND', subjectUser: someone, details: { days: null, until: '9999-12-31T00:00' } })))
            .toBe('someone 님을 무기한 정지했습니다')
    })

    it('신고 숨김은 대상 이름에 맞는 조사와 처리 건수', () => {
        const item = { action: 'REPORT_HIDE', subjectUser: someone, target: { type: 'REVIEW', path: '/reviews/3' }, details: { reportCount: 3 } }
        expect(text(auditSentence(item))).toBe('someone 님의 리뷰를 숨기고 신고 3건을 처리했습니다')
    })

    it('신고 없이 숨긴 기록은 처리 건수 없이 말하고 메모는 보조 줄', () => {
        const item = { action: 'CONTENT_HIDE', subjectUser: someone, target: { type: 'POST_COMMENT', path: '/board/3' }, note: '광고', details: { preview: '숨긴 댓글' } }
        expect(text(auditSentence(item))).toBe('someone 님의 게시글 댓글을 신고 없이 숨겼습니다')
        expect(auditNotes(item)).toEqual(['“숨긴 댓글”', '메모: 광고'])
    })

    it('아티스트 사진 기록은 대상 이름을 링크 글자로, 이름이 없으면 기록에 남은 이름', () => {
        const target = { type: 'ARTIST', id: 5, path: '/admin/artists/5', label: '검정치마', deleted: false }
        const pieces = auditSentence({ action: 'ARTIST_MEDIA_SET', target, details: { kind: 'PHOTO', fileName: 'a.jpg' } })
        expect(pieces[0]).toEqual({ target, label: '검정치마' })
        expect(text(pieces)).toBe('검정치마의 프로필 사진을 직접 지정했습니다')

        const unnamed = auditSentence({ action: 'ARTIST_MEDIA_RELEASE', target: { ...target, label: null }, details: { kind: 'BANNER', artistName: '새소년' } })
        expect(unnamed[0].label).toBe('새소년')
        expect(text(unnamed)).toBe('새소년의 배경 사진 지정을 풀었습니다')
    })

    it('작업 바로 실행은 작업 탭의 그 작업 자리로 이어짐', () => {
        const target = { type: 'JOB_RUN', id: 3, path: '/admin/jobs#CHART_SYNC', label: 'CHART_SYNC', deleted: false }
        const pieces = auditSentence({ action: 'JOB_RUN', target, details: { job: 'CHART_SYNC' } })
        expect(pieces[0].target).toBe(target)
        expect(text(pieces)).toBe('차트 동기화를 바로 실행했습니다')
    })

    it('로그아웃은 끊은 기기 수를 덧붙이고 메모는 보조 줄', () => {
        const item = { action: 'USER_SESSIONS_REVOKE', subjectUser: someone, note: '비밀번호 유출 문의', details: { revokedFamilies: 2 } }
        expect(text(auditSentence(item))).toBe('someone 님을 모든 기기에서 로그아웃했습니다 (기기 2대)')
        expect(auditNotes(item)).toEqual(['메모: 비밀번호 유출 문의'])
    })
})

describe('userLabels', () => {
    it('최근 방문은 오늘·어제·n일 전, 일주일 넘으면 날짜', () => {
        expect(formatVisitDay('2026-12-03', '2026-12-03')).toBe('오늘')
        expect(formatVisitDay('2026-12-02', '2026-12-03')).toBe('어제')
        expect(formatVisitDay('2026-11-28', '2026-12-03')).toBe('5일 전')
        expect(formatVisitDay('2026-11-01', '2026-12-03')).toBe('11.01')
        expect(formatVisitDay(null, '2026-12-03')).toBe('기록 없음')
    })

    it('날짜 계산은 달·해를 넘어도 하루 단위', () => {
        expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
        expect(daysBetween('2025-12-31', '2026-01-02')).toBe(2)
        expect(formatShortDate('2025-11-30T10:00:00', 2026)).toBe('2025.11.30')
    })

    it('목록 방문 막대는 방문 1, 안 옴 0, 기록 전은 빈칸', () => {
        const window = { from: '2026-11-29', to: '2026-12-03', since: '2026-11-30' }
        expect(visitSeries(window, ['2026-12-01', '2026-12-03'])).toEqual([null, 0, 1, 0, 1])
        expect(visitSeries({ ...window, since: null }, [])).toEqual([null, null, null, null, null])
    })

    it('가입 경로 문장과 정지 기한', () => {
        expect(signupSentence('GOOGLE')).toBe('구글로 가입')
        expect(signupSentence('PASSWORD')).toBe('이메일로 가입')
        expect(suspensionUntilText('2026-12-10T10:00:00')).toBe('12월 10일까지')
        expect(suspensionUntilText('9999-12-31T00:00:00')).toBe('무기한')
    })
})

describe('jobLabels', () => {
    const today = '2026-12-03'

    it('실행 시각은 오늘·어제·내일, 그 밖은 날짜로', () => {
        expect(formatRunMoment('2026-12-03T05:30:00', today)).toBe('오늘 05:30')
        expect(formatRunMoment('2026-12-02T04:00:00', today)).toBe('어제 04:00')
        expect(formatRunMoment('2026-12-04T05:30:00', today)).toBe('내일 05:30')
        expect(formatRunMoment('2026-11-28T03:50:00', today)).toBe('11월 28일 03:50')
        expect(formatRunMoment('2025-12-31T03:50:00', today)).toBe('2025년 12월 31일 03:50')
    })

    it('걸린 시간은 1분 아래 초 단위, 그 위 분·시간 단위', () => {
        expect(formatDuration('2026-12-03T05:30:00', '2026-12-03T05:30:40')).toBe('40초')
        expect(formatDuration('2026-12-03T05:30:00', '2026-12-03T05:30:00.400')).toBe('1초 미만')
        expect(formatDuration('2026-12-03T05:30:00', '2026-12-03T05:42:10')).toBe('12분')
        expect(formatDuration('2026-12-03T05:30:00', '2026-12-03T07:05:00')).toBe('1시간 35분')
        expect(formatDuration('2026-12-03T05:30:00', null)).toBe('')
        const start = new Date('2026-12-03T05:30:00').getTime()
        expect(formatElapsed('2026-12-03T05:30:00', start + 20_000)).toBe('방금 시작')
        expect(formatElapsed('2026-12-03T05:30:00', start + 3 * 60_000)).toBe('3분째')
    })

    it('지표 값은 숫자·시각·날짜·없음을 구분', () => {
        expect(formatGaugeValue(1240, today)).toBe('1,240')
        expect(formatGaugeValue('2026-12-03T04:00:12', today)).toBe('오늘 04:00')
        expect(formatGaugeValue('2026-12-02', today)).toBe('12월 2일')
        expect(formatGaugeValue(null, today)).toBe('기록 없음')
    })

    it('수동 실행은 누른 관리자를 함께', () => {
        expect(triggerText({ trigger: 'SCHEDULE' })).toBe('예약')
        expect(triggerText({ trigger: 'MANUAL', triggeredBy: { id: 1, username: 'haengguk' } })).toBe('수동 · haengguk')
    })
})
