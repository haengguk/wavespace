const FIRST_DECADE = 1960

// 발매 연도는 연대로만 고름. 올해가 든 연대부터 최근 순, 값은 'd1990' 꼴
function decadeOptions() {
    const options = [{ value: '', label: '전체' }]
    for (let decade = Math.floor(new Date().getFullYear() / 10) * 10; decade >= FIRST_DECADE; decade -= 10) {
        options.push({ value: `d${decade}`, label: `${decade}년대` })
    }
    return options
}

export const DECADE_OPTIONS = decadeOptions()

// 'd2010' → '2010년대'. 목록에 없는 예전 주소의 한 해('y2024')도 '2024년'으로 보임
export const periodLabel = (period) => (period ? `${period.slice(1)}${period.startsWith('d') ? '년대' : '년'}` : undefined)

// 주소의 year·decade를 하나의 선택값으로. 둘 다 있으면 year 우선
export function readPeriod(searchParams) {
    const year = Number(searchParams.get('year'))
    const decade = Number(searchParams.get('decade'))
    if (Number.isInteger(year) && year >= 1900 && year <= 2100) return `y${year}`
    if (Number.isInteger(decade) && decade >= 1900 && decade <= 2100 && decade % 10 === 0) return `d${decade}`
    return ''
}

export function periodParams(period) {
    if (period.startsWith('y')) return { year: period.slice(1) }
    if (period.startsWith('d')) return { decade: period.slice(1) }
    return {}
}

export const genreOptions = (genres) => [
    { value: '', label: '전체' },
    ...(Array.isArray(genres) ? genres : []).map((genre) => ({ value: genre.code, label: genre.label })),
]
