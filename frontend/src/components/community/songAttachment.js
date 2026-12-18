// 글에 첨부한 곡의 공용 형식: { itunesTrackId, title, artist, imageUrl, previewUrl }

export const songFromPicked = (item) => ({
    itunesTrackId: item.itunesId,
    title: item.title,
    artist: item.artist,
    imageUrl: item.cover,
    previewUrl: item.raw?.previewUrl,
})

// MusicEmbed가 받는 게시글 모양으로
export const songSource = (song) => ({
    songTitle: song.title,
    songArtist: song.artist,
    songImageUrl: song.imageUrl,
    songItunesTrackId: song.itunesTrackId,
})

export const songPayload = (song) => (song
    ? {
        itunesTrackId: Number(song.itunesTrackId),
        songTitle: song.title,
        songArtist: song.artist,
        songImageUrl: song.imageUrl,
        previewUrl: song.previewUrl,
    }
    : {})
