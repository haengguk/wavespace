import { artistPath } from './concert'

export const isAlbumReview = (review) => review?.targetType === 'ALBUM'

// 대상 종류 이름. 리뷰 대상 카드·접근성 문구가 같이 사용
export const SUBJECT_KIND_LABEL = { SONG: '곡', ALBUM: '앨범', ARTIST: '아티스트' }

// 아티스트 화면 링크. 이름만 있고 ID가 없으면 이름 검색으로 이동
export const artistSubjectPath = (name, itunesArtistId) =>
    name ? artistPath({ name, itunesArtistId }) : undefined

const artistOf = (name, itunesArtistId) => (name ? { name, to: artistSubjectPath(name, itunesArtistId) } : null)

// 리뷰 상세 대상(ReviewDetailResponseDto.target) 화면 주소. 아티스트는 이름 경로에 iTunes 아티스트 ID 부착
export function reviewTargetPath(target) {
    if (target.type === 'ARTIST') return artistSubjectPath(target.title, target.itunesId)
    return `${target.type === 'ALBUM' ? '/albums' : '/songs'}/${target.itunesId}`
}

// 대상 종류(targetType)별 링크·제목·보조 줄·표지. 피드 항목(song 중첩)과 리뷰 응답(평면) 모두 받음.
// imageShape는 표지 모양: square(곡·앨범 커버), round(아티스트 이니셜 원)
// artist는 곡·앨범의 아티스트 이름과 화면 주소. 보조 줄에서 아티스트만 따로 링크할 때 사용
const SUBJECTS = {
    ALBUM: (review) => ({
        kind: 'ALBUM',
        to: review.itunesCollectionId ? `/albums/${review.itunesCollectionId}` : undefined,
        title: review.albumTitle,
        sub: review.albumArtist ? `${review.albumArtist} · 앨범` : '앨범',
        artist: artistOf(review.albumArtist),
        cover: review.albumImageUrl,
        imageShape: 'square',
        isAlbum: true,
    }),
    // 커버 대신 위키미디어 사진(photo). 찾은 사진이 없으면 null이라 기본 실루엣
    ARTIST: (review) => ({
        kind: 'ARTIST',
        to: artistSubjectPath(review.artistName, review.itunesArtistId),
        title: review.artistName,
        sub: '아티스트',
        cover: undefined,
        photo: review.artistImage ?? null,
        imageShape: 'round',
        isAlbum: false,
    }),
    SONG: (review) => {
        const song = review?.song
        if (song) {
            return {
                kind: 'SONG',
                to: `/songs/${song.itunesTrackId || song.id}`,
                title: song.title,
                sub: song.artist,
                artist: artistOf(song.artist, song.itunesArtistId),
                cover: song.imageUrl,
                imageShape: 'square',
                isAlbum: false,
            }
        }
        const songKey = review?.songItunesTrackId || review?.songId
        return {
            kind: 'SONG',
            to: songKey ? `/songs/${songKey}` : undefined,
            title: review?.songTitle,
            sub: review?.songArtist,
            artist: artistOf(review?.songArtist, review?.songItunesArtistId),
            cover: review?.songImageUrl,
            imageShape: 'square',
            isAlbum: false,
        }
    },
}

// targetType이 없는 예전 응답은 곡으로 처리
export function reviewSubject(review) {
    const build = SUBJECTS[review?.targetType] ?? SUBJECTS.SONG
    return build(review)
}
