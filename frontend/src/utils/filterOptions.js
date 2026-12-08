const FIRST_DECADE = 1960
const NEWEST_SINGLE_YEAR_FLOOR = 2020

// 최근 몇 해는 한 해씩, 그 앞은 연대로 묶음. 값은 'y2024' · 'd1990' 꼴
function yearOptions() {
    const thisYear = new Date().getFullYear()
    const options = [{ value: '', label: '전체' }]
    for (let year = thisYear; year >= NEWEST_SINGLE_YEAR_FLOOR; year -= 1) {
        options.push({ value: `y${year}`, label: `${year}년`, group: '최근' })
    }
    for (let decade = NEWEST_SINGLE_YEAR_FLOOR - 10; decade >= FIRST_DECADE; decade -= 10) {
        options.push({ value: `d${decade}`, label: `${decade}년대`, group: '연대별' })
    }
    return options
}

export const YEAR_OPTIONS = yearOptions()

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

// 목록에 없는 값(주소에 직접 넣은 장르 등)은 값 그대로 표시
export const optionLabel = (options, value) => options.find((option) => option.value === value)?.label ?? (value || '전체')

export const genreOptions = (genres) => [
    { value: '', label: '전체' },
    ...(Array.isArray(genres) ? genres : []).map((genre) => ({ value: genre.code, label: genre.label })),
]
