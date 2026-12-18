// 글에 첨부한 곡의 공용 형식: { itunesTrackId, title, artist, imageUrl, previewUrl }

export const songFromPicked = (item) => ({
    itunesTrackId: item.itunesId,
    title: item.title,
    artist: item.artist,
    imageUrl: item.cover,
    previewUrl: item.raw?.previewUrl,
})

export const songFromPost = (post) => (post?.songTitle
    ? { itunesTrackId: post.songItunesTrackId, title: post.songTitle, artist: post.songArtist, imageUrl: post.songImageUrl }
    : null)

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

export const isSameSong = (before, after) => before === after
    || Boolean(before && after && String(before.itunesTrackId) === String(after.itunesTrackId))

// 수정 요청에 실을 곡. 그대로면 비워 보내 서버가 기존 곡을 유지하고, 뺐을 때만 removeSong
export const songChange = (before, after) => {
    if (isSameSong(before, after)) return {}
    return after ? songPayload(after) : { removeSong: true }
}
