import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { reviewSubject } from '../../utils/reviewSubject'
import CoverCard from './CoverCard'
import SubjectSubline from './SubjectSubline'

const renderInRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('SubjectSubline', () => {
    it('곡은 아티스트만 링크하고 종류를 뒤에 붙임', () => {
        const subject = reviewSubject({ song: { id: 3, title: 'Believer', artist: 'Imagine Dragons', itunesArtistId: 9 } })
        const { container } = renderInRouter(<SubjectSubline subject={subject} withKind />)

        expect(screen.getByRole('link', { name: 'Imagine Dragons' })).toHaveAttribute('href', '/artists/Imagine%20Dragons?id=9')
        expect(container).toHaveTextContent('Imagine Dragons · 곡')
    })

    it('앨범도 곡과 같은 순서로 아티스트 링크 뒤에 종류', () => {
        const subject = reviewSubject({ targetType: 'ALBUM', itunesCollectionId: 5, albumTitle: 'Evolve', albumArtist: '아이유' })
        const { container } = renderInRouter(<SubjectSubline subject={subject} />)

        expect(screen.getByRole('link', { name: '아이유' })).toHaveAttribute('href', `/artists/${encodeURIComponent('아이유')}`)
        expect(container).toHaveTextContent('아이유 · 앨범')
    })

    it('아티스트 리뷰는 링크 없이 종류만', () => {
        const subject = reviewSubject({ targetType: 'ARTIST', artistName: '아이유', itunesArtistId: 1 })
        renderInRouter(<SubjectSubline subject={subject} />)

        expect(screen.queryByRole('link')).not.toBeInTheDocument()
        expect(screen.getByText('아티스트')).toBeInTheDocument()
    })
})

describe('CoverCard', () => {
    it('제목 링크와 아티스트 링크를 따로 둠', () => {
        renderInRouter(<CoverCard to="/songs/1" title="Thunder" artist="Imagine Dragons" artistTo="/artists/Imagine%20Dragons" />)

        expect(screen.getByRole('link', { name: 'Thunder' })).toHaveAttribute('href', '/songs/1')
        expect(screen.getByRole('link', { name: 'Imagine Dragons' })).toHaveAttribute('href', '/artists/Imagine%20Dragons')
    })

    it('artistTo가 없으면 아티스트는 글자로만', () => {
        renderInRouter(<CoverCard to="/songs/1" title="Thunder" artist="곡 · Imagine Dragons" />)

        expect(screen.getAllByRole('link')).toHaveLength(1)
        expect(screen.getByText('곡 · Imagine Dragons')).toBeInTheDocument()
    })
})
