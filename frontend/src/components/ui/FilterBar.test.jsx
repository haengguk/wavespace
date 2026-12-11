import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import FilterBar from './FilterBar'
import Select from './Select'

const GENRES = [{ value: '', label: '전체' }, { value: 'ROCK', label: '록' }]
const SORTS = [{ value: 'popular', label: '인기순' }, { value: 'latest', label: '최신순' }]

function Bar({ initial = '' }) {
    const [genre, setGenre] = useState(initial)
    return (
        <FilterBar onReset={genre ? () => setGenre('') : null}>
            <Select variant="sort" label="정렬" value="popular" options={SORTS} onChange={() => {}} />
            <Select variant="filter" label="장르" value={genre} options={GENRES} onChange={setGenre} />
        </FilterBar>
    )
}

describe('FilterBar', () => {
    it('걸지 않은 조건은 이름만, 건 조건은 값과 검정 면으로 보이고 온전한 이름은 늘 읽힘', async () => {
        const events = userEvent.setup()
        render(<Bar />)
        expect(screen.getByRole('combobox', { name: '정렬 인기순' })).toHaveTextContent(/^인기순$/)
        const genre = screen.getByRole('combobox', { name: '장르 전체' })
        expect(genre).toHaveTextContent(/^장르$/)
        expect(genre).not.toHaveClass('bg-mb-accent')

        await events.click(genre)
        await events.click(screen.getByRole('option', { name: '록' }))
        expect(screen.getByRole('combobox', { name: '장르 록' })).toHaveTextContent(/^록$/)
        expect(screen.getByRole('combobox', { name: '장르 록' })).toHaveClass('bg-mb-accent')
    })

    it('필터 초기화는 조건이 걸렸을 때만 나오고, 누르면 초점이 줄의 첫 단추로 감', async () => {
        const events = userEvent.setup()
        render(<Bar initial="ROCK" />)

        await events.click(screen.getByRole('button', { name: '필터 초기화' }))
        expect(screen.queryByRole('button', { name: '필터 초기화' })).toBeNull()
        expect(screen.getByRole('combobox', { name: '정렬 인기순' })).toHaveFocus()
    })

    it('선택지를 아직 모르는 값이면 빈 알약 대신 조건 이름을 보임', () => {
        render(<Bar initial="JAZZ" />)
        expect(screen.getByRole('combobox', { name: /^장르/ })).toHaveTextContent(/^장르$/)
    })
})
