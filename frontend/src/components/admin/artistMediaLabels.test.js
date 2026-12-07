import { describe, expect, it } from 'vitest'
import { commonsNameOf, photoStateLabel } from './artistMediaLabels'
import { auditSentence } from './auditLabels'

describe('artistMediaLabels', () => {
    it('파일 이름, File: 접두사, 파일 페이지와 Special:FilePath 주소를 공용 파일 이름으로', () => {
        expect(commonsNameOf(' Frank_Ocean_2022.jpg ')).toBe('Frank Ocean 2022.jpg')
        expect(commonsNameOf('File:Frank Ocean.jpg')).toBe('Frank Ocean.jpg')
        expect(commonsNameOf('https://commons.wikimedia.org/wiki/File:Frank_Ocean_%282013%29.jpg')).toBe('Frank Ocean (2013).jpg')
        expect(commonsNameOf('https://commons.wikimedia.org/wiki/Special:FilePath/Stage.jpg?width=330')).toBe('Stage.jpg')
        expect(commonsNameOf('https://commons.wikimedia.org/wiki/File:%E0%A4%A')).toBe('')
    })

    it('관리자 지정이 출처보다 앞서고 나머지는 상태로', () => {
        expect(photoStateLabel('FOUND', 'MANUAL')).toBe('관리자 지정')
        expect(photoStateLabel('FOUND', 'WIKIMEDIA')).toBe('위키미디어')
        expect(photoStateLabel('NONE', null)).toBe('없음')
        expect(photoStateLabel('PENDING', null)).toBe('확인 전')
    })

    it('감사 기록 문장은 지정·초점 변경·해제를 구분', () => {
        const target = { type: 'ARTIST', id: 3, path: '/admin/artists/3', label: 'Frank Ocean' }
        const text = (item) => auditSentence(item).map((piece) => piece.text ?? piece.target.label).join('')

        expect(text({ action: 'ARTIST_MEDIA_SET', target, details: { kind: 'PHOTO', fileName: 'A.jpg' } }))
            .toBe('Frank Ocean의 프로필 사진을 직접 지정했습니다')
        expect(text({ action: 'ARTIST_MEDIA_SET', target, details: { kind: 'BANNER', fileName: 'B.jpg', previousFile: 'B.jpg', focusY: 40 } }))
            .toBe('Frank Ocean의 배경 사진 초점을 40%로 맞췄습니다')
        expect(text({ action: 'ARTIST_MEDIA_RELEASE', target, details: { kind: 'BANNER' } }))
            .toBe('Frank Ocean의 배경 사진 지정을 풀었습니다')
    })
})
