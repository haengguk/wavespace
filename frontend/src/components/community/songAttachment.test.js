import { describe, expect, it } from 'vitest'
import { songPayload } from './songAttachment'

const HOTLINE = { itunesTrackId: '1440843974', title: 'Hotline Bling', artist: 'Drake', imageUrl: 'cover.jpg', previewUrl: 'preview.m4a' }

describe('songAttachment', () => {
    it('곡 번호는 숫자로 보내고, 곡이 없으면 아무 필드도 보내지 않음', () => {
        expect(songPayload(HOTLINE)).toEqual({ itunesTrackId: 1440843974, songTitle: 'Hotline Bling', songArtist: 'Drake', songImageUrl: 'cover.jpg', previewUrl: 'preview.m4a' })
        expect(songPayload(null)).toEqual({})
    })
})
