import { describe, expect, it } from 'vitest'
import { isSameSong, songChange, songFromPost, songPayload } from './songAttachment'

const WONDERWALL = { itunesTrackId: 1525933490, title: 'Wonderwall', artist: 'Oasis', imageUrl: null }
const HOTLINE = { itunesTrackId: '1440843974', title: 'Hotline Bling', artist: 'Drake', imageUrl: 'cover.jpg', previewUrl: 'preview.m4a' }

describe('songAttachment', () => {
    it('글의 곡을 첨부 형식으로 바꾸고, 곡이 없는 글은 null', () => {
        expect(songFromPost({ songTitle: 'Wonderwall', songArtist: 'Oasis', songImageUrl: null, songItunesTrackId: 1525933490 })).toEqual(WONDERWALL)
        expect(songFromPost({ title: '곡 없는 글', songTitle: null })).toBeNull()
    })

    it('곡 번호는 숫자로 보내고, 곡이 없으면 아무 필드도 보내지 않음', () => {
        expect(songPayload(HOTLINE)).toEqual({ itunesTrackId: 1440843974, songTitle: 'Hotline Bling', songArtist: 'Drake', songImageUrl: 'cover.jpg', previewUrl: 'preview.m4a' })
        expect(songPayload(null)).toEqual({})
    })

    it('수정에는 바뀐 곡만 싣고, 뺐을 때만 removeSong을 보냄', () => {
        expect(songChange(WONDERWALL, WONDERWALL)).toEqual({})
        expect(songChange(null, null)).toEqual({})
        expect(songChange(WONDERWALL, HOTLINE)).toMatchObject({ itunesTrackId: 1440843974 })
        expect(songChange(null, HOTLINE)).toMatchObject({ itunesTrackId: 1440843974 })
        expect(songChange(WONDERWALL, null)).toEqual({ removeSong: true })
    })

    it('뺐다가 같은 곡을 다시 고르면 바꾸지 않은 것으로 봄', () => {
        expect(isSameSong(WONDERWALL, { ...WONDERWALL, itunesTrackId: '1525933490' })).toBe(true)
    })

    it('iTunes 번호가 없는 예전 곡도 그대로 두면 같은 곡', () => {
        const legacy = { itunesTrackId: null, title: '예전 곡' }
        expect(songChange(legacy, legacy)).toEqual({})
    })
})
