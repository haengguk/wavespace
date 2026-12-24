import { addDays } from './userLabels'
import { formatCount } from '../../utils/adminStats'

export const RUN_STATUS_LABELS = {
    RUNNING: '실행 중',
    SUCCEEDED: '성공',
    PARTIAL: '부분 성공',
    FAILED: '실패',
    SKIPPED: '건너뜀',
}

// AdminBadge의 tone. 실행 띠(RunStrip)와 같은 색 계열이라 부분 성공도 회색이 아니라 호박
const RUN_STATUS_TONES = { SUCCEEDED: 'ok', PARTIAL: 'warn', FAILED: 'danger', RUNNING: 'info' }
export const runStatusTone = (status) => RUN_STATUS_TONES[status] ?? 'plain'

// 수동 실행 확인 문구. 호출량·대상 수·걸리는 시간은 서버 설정 기본값 기준
export const MANUAL_RUN_NOTES = {
    CHART_SYNC: 'Apple 차트를 다시 받고, 차트에 새로 든 곡을 iTunes에서 찾습니다. 몇 분 걸릴 수 있습니다.',
    CATALOG_REVALIDATE: '확인한 지 오래된 곡부터 iTunes에서 다시 조회합니다. 호출은 설정된 상한(기본 10회)까지입니다.',
    RELEASE_SYNC: '앨범 차트와 아티스트를 돌며 최근 발매 앨범을 iTunes에서 찾습니다. 몇 분 걸릴 수 있습니다.',
    ARTIST_IMAGE_SYNC: '사진·배경을 확인할 아티스트를 위키데이터·MusicBrainz·Fanart.tv에서 찾습니다. 한 번에 최대 200명이고 몇 분 걸릴 수 있습니다.',
    DIG_POOL_SYNC: '최근 30일에 높게 평가하거나 담은 아티스트의 비슷한 아티스트를 ListenBrainz에서 찾고, 한 번에 최대 60명의 대표곡을 iTunes에서 모읍니다. 장르별 인기곡 목록도 Apple 피드에서 새로 받습니다. 몇 분 걸릴 수 있습니다.',
    CATALOG_EXPAND: '하위 장르 인기곡과 위키데이터에서 새 아티스트를 찾아 한 번에 최대 300명의 대표곡을 iTunes에서 모으고, 최대 100명의 비슷한 아티스트를 ListenBrainz에서 받습니다. 15~30분, 길면 50분 걸리고 그동안 음악 검색이 느려질 수 있습니다.',
    CONCERT_SYNC: 'KOPIS 호출이 최대 500회 일어나고 10분 넘게 걸릴 수 있습니다.',
    WEEKLY_DIG: '최근 30일에 방문한 회원 가운데 이번 주 묶음이 없는 회원의 디깅 15곡을 만들고, 12주가 지난 묶음을 지웁니다. 외부 호출은 없고 한 번에 최대 500명입니다.',
    SONG_VERSION_LINK: '아티스트와 제목이 같고 길이 차이가 3초, 발매 연도 차이가 10년 이내인 곡을 같은 곡으로 묶어 평가 수와 평균을 합칩니다. 외부 호출은 없고, 리뷰는 원래 곡에 그대로 남습니다.',
    TASTE_NEIGHBOR_SYNC: '같이 평가한 아티스트가 5팀 이상인 회원 쌍의 취향 일치를 모두 다시 계산해 이웃 목록을 새로 만듭니다. 외부 호출은 없고, 계산하는 동안 회원 탈퇴 처리가 잠시 기다립니다.',
}

// 서버 시각 문자열(한국 시간, 시간대 없음)을 그대로 읽음. "오늘 05:30", "어제 05:30", "12월 1일 05:30"
export const formatRunMoment = (value, today) => {
    if (!value) return ''
    const day = value.slice(0, 10)
    const time = value.slice(11, 16)
    if (day === today) return `오늘 ${time}`
    if (day === addDays(today, -1)) return `어제 ${time}`
    if (day === addDays(today, 1)) return `내일 ${time}`
    const [year, month, date] = day.split('-').map(Number)
    const prefix = year === Number(today.slice(0, 4)) ? '' : `${year}년 `
    return `${prefix}${month}월 ${date}일 ${time}`
}

const minutesText = (totalMinutes) => {
    if (totalMinutes < 60) return `${totalMinutes}분`
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    return minutes === 0 ? `${hours}시간` : `${hours}시간 ${minutes}분`
}

// 걸린 초 → "1초 미만", "40초", "12분", "1시간 5분". 빠른 작업의 추이 굴곡이 글자에서도 보이도록 1분 아래는 초 단위
export const formatSeconds = (seconds) => {
    if (seconds == null || !Number.isFinite(seconds)) return ''
    if (seconds < 1) return '1초 미만'
    if (seconds < 60) return `${Math.floor(seconds)}초`
    return minutesText(Math.floor(seconds / 60))
}

export const formatDuration = (startedAt, finishedAt) => {
    if (!startedAt || !finishedAt) return ''
    return formatSeconds((new Date(finishedAt).getTime() - new Date(startedAt).getTime()) / 1000)
}

// 실행 중 경과. 시작 직후는 분 대신 "방금 시작"
export const formatElapsed = (startedAt, now) => {
    const minutes = Math.floor((now - new Date(startedAt).getTime()) / 60_000)
    if (!Number.isFinite(minutes) || minutes < 1) return '방금 시작'
    return `${minutesText(minutes)}째`
}

// 지표 값: 숫자는 천 단위, 시각은 "오늘 04:00", 날짜는 "12월 2일", 없으면 "기록 없음"
export const formatGaugeValue = (value, today) => {
    if (value === null || value === undefined) return '기록 없음'
    if (typeof value === 'number') return formatCount(value)
    if (typeof value === 'boolean') return value ? '예' : '아니요'
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return formatRunMoment(value, today)
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, date] = value.split('-').map(Number)
        return year === Number(today.slice(0, 4)) ? `${month}월 ${date}일` : `${year}년 ${month}월 ${date}일`
    }
    return String(value)
}

export const triggerText = (run) => {
    if (run.trigger !== 'MANUAL') return '예약'
    return run.triggeredBy?.username ? `수동 · ${run.triggeredBy.username}` : '수동'
}

export const RUN_STRIP_ORDER = ['SUCCEEDED', 'PARTIAL', 'FAILED', 'SKIPPED']

// 상태 띠를 낭독기로 읽을 한 줄. 상태마다 횟수, 없는 상태는 뺌
export function runStripSummary(runs) {
    if (runs.length === 0) return '끝난 실행 기록 없음'
    const parts = RUN_STRIP_ORDER
        .map((status) => [status, runs.filter((run) => run.status === status).length])
        .filter(([, count]) => count > 0)
        .map(([status, count]) => `${RUN_STATUS_LABELS[status]} ${count}번`)
    return `최근 ${runs.length}회 실행: ${parts.join(', ')}`
}
