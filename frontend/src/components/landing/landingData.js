import { ListMusic, MessagesSquare, Star, Ticket } from 'lucide-react'

// 랜딩 데이터 주소와 큐레이션. 곡·커버·미리듣기·평점·공연·세트리스트는 실제 공개 API, 글과 취향 표의 이름·별점은 예시
const SONG_COUNT = 20
export const SONGS_URL = `/api/rankings?type=SONG&size=${SONG_COUNT}`
// 순위는 두 명 이상 평가한 곡만이라 초기에는 비거나 몇 곡뿐. 모자랄 때만 인기 곡 조회
export const popularUrl = (ranked) => (ranked.length < SONG_COUNT ? `/api/songs/popular?size=${SONG_COUNT}` : null)
export const CONCERTS_URL = '/api/concerts?size=1'
export const previewsUrl = (ids) => (ids.length > 0 ? `/api/music/previews/songs?ids=${ids.join(',')}` : null)

const fromRanking = (item) => ({
    itunesId: item.itunesId,
    title: item.title,
    artist: item.artist,
    album: item.album,
    cover: item.imageUrl,
    genre: item.genre ?? null,
    releaseYear: item.releaseYear ?? null,
    averageRating: item.averageRating ?? null,
    ratingCount: item.ratingCount ?? 0,
})

// 평가가 없는 인기 곡은 평균이 0으로 옴. 0점으로 보이지 않게 비움
const fromPopular = (song) => ({
    itunesId: song.itunesTrackId,
    title: song.title,
    artist: song.artist,
    album: song.album,
    cover: song.imageUrl,
    genre: song.genre ?? null,
    releaseYear: song.releaseYear || null,
    averageRating: song.reviewCount > 0 ? song.averageRating : null,
    ratingCount: song.reviewCount ?? 0,
})

// 순위 곡 먼저, 모자란 만큼 순위에 없는 인기 곡
export const landingSongs = (ranked, popular) => {
    const songs = ranked.map(fromRanking)
    const seen = new Set(songs.map((song) => song.itunesId))
    return [...songs, ...popular.map(fromPopular).filter((song) => song.itunesId && !seen.has(song.itunesId))].slice(0, SONG_COUNT)
}

// iTunes 커버 주소의 크기 부분만 교체(100x100bb → 300x300bb)
export const coverAt = (url, px) => (url ? url.replace(/\d+x\d+bb\./, `${px}x${px}bb.`) : null)

export const subjectLine = (track) => (track ? `${track.artist} · ${track.title}` : '')

export const toQueueItem = (track) => ({
    id: track.id,
    title: track.title,
    artist: track.artist,
    cover: track.cover,
    previewUrl: track.previewUrl,
    to: `/songs/${track.itunesId}`,
})

// 커뮤니티 탭 글 카드의 글쓴이·문구, 취향 표의 상대 이름(예시)
export const POST = {
    author: 'lowtide',
    time: '2시간 전',
    text: '요즘 퇴근길엔 이 곡만 돌려 듣고 있어요. 전주 몇 초 만에 하루가 정리되는 느낌. 비슷한 결의 곡 있으면 추천 부탁해요.',
    likes: 24,
    comments: 8,
}

export const formatAverage = (value) => (value == null ? null : Number(value).toFixed(1))

// 장면별 곡 배분. 같은 곡이 장면마다 되풀이되지 않도록 순위 구간을 나누고, 모자라면 앞쪽 곡으로 채움
const playable = (tracks) => tracks.filter((track) => track.previewUrl)

const fill = (picked, pool, size) => {
    const out = [...picked]
    for (const track of pool) {
        if (out.length >= size) break
        if (!out.includes(track)) out.push(track)
    }
    return out.slice(0, size)
}

// 히어로 무대 아홉 장. 미리듣기 되는 곡 먼저. 가운데부터 오른쪽·왼쪽 번갈아(0, 1, -1, 2, -2 …) 앞 순위가 가운데
const STAGE_SIZE = 9
export const stageOffsets = (count) => Array.from({ length: count }, (_, index) => (index === 0 ? 0 : (index % 2 === 1 ? 1 : -1) * Math.ceil(index / 2)))
export const stageTracks = (tracks) => fill(playable(tracks), tracks, STAGE_SIZE)

// 디깅 덱이 피하는 네 곡. 기록 탭 별점 카드 곡(Shivers)과 순위 앞쪽 곡이 덱 첫 장에 겹치지 않게
const DIG_SKIP_TITLES = ['Shivers', 'Karma Police', 'Yellow', "Can't Stop"]
const skipTracks = (tracks) => {
    const pool = playable(tracks)
    const preferred = DIG_SKIP_TITLES
        .map((title) => pool.find((track) => track.title.toLowerCase().startsWith(title.toLowerCase())))
        .filter(Boolean)
    return fill(preferred, pool, DIG_SKIP_TITLES.length)
}

// 디깅 덱 다섯 장. 순위 뒤쪽에서
export const DIG_SIZE = 5
export const digTracks = (tracks) => {
    const used = new Set(skipTracks(tracks).map((track) => track.id))
    const fresh = playable(tracks).filter((track) => !used.has(track.id))
    const back = playable(tracks.slice(STAGE_SIZE)).filter((track) => !used.has(track.id))
    return fill(back, [...fresh, ...playable(tracks)], DIG_SIZE)
}

// 마무리 띠 일곱 장. 순위 끝쪽에서
const STRIP_SIZE = 7
export const stripTracks = (tracks) => fill(tracks.slice(-STRIP_SIZE).reverse(), tracks, STRIP_SIZE)

const cover = (path) => `https://is1-ssl.mzstatic.com/image/thumb/${path}/100x100bb.jpg`

// 순위 응답이 오기 전 탭 색. 오른쪽 그림에 세울 곡과 같은 커버
const COVERS = {
    shivers: cover('Music125/v4/c5/d8/c6/c5d8c675-63e3-6632-33db-2401eabe574d/190296491412.jpg'),
    divide: cover('Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg'),
    tomAndJerry: cover('Music221/v4/6c/ac/34/6cac34de-b0cd-d637-fcd7-c6b297dde7b3/26UM1IM34215.rgb.jpg'),
    superpowers: cover('Music126/v4/24/4f/ec/244fec58-ea20-e0b0-eea6-e06c6aff948b/23UMGIM14483.rgb.jpg'),
}

// 기능 탭. 문구는 실제 기능 그대로(지어낸 수치 없음), 제목은 모두 마침표로 끝냄
export const FEATURES = [
    {
        key: 'record',
        label: '기록',
        icon: Star,
        fallback: COVERS.shivers,
        title: '들은 날의 별점과 한 줄이 쌓입니다.',
        text: '0.5점부터 5점까지 반 개 단위로 매기고, 들은 날과 다시 들은 음악을 함께 남깁니다. 리뷰에는 좋아요와 댓글이 이어집니다.',
        more: { to: '/reviews', label: '리뷰 둘러보기' },
    },
    {
        key: 'list',
        label: '리스트',
        icon: ListMusic,
        fallback: COVERS.divide,
        title: '순위를 매기거나, 그냥 모아 두거나.',
        text: '배너 이미지를 올려 꾸미고, 아끼는 리스트는 프로필에 고정해 둡니다.',
        more: { to: '/lists', label: '리스트 둘러보기' },
    },
    {
        key: 'community',
        label: '커뮤니티',
        icon: MessagesSquare,
        fallback: COVERS.tomAndJerry,
        title: '추천글에 붙인 곡은 바로 들어 봅니다.',
        text: '읽는 사람은 글을 떠나지 않고 30초 미리듣기로 곡을 확인합니다. 곡 없이 쓰는 자유글과 댓글로도 이야기가 이어집니다.',
        more: { to: '/community', label: '커뮤니티 둘러보기' },
    },
    {
        key: 'live',
        label: '공연',
        icon: Ticket,
        fallback: COVERS.superpowers,
        title: '다가오는 공연과 지난 세트리스트.',
        text: '국내 공연 일정은 공연예술통합전산망에서, 그날 부른 곡은 setlist.fm에서 가져와 곡 화면과 이어 둡니다.',
        more: { to: '/concerts', label: '공연 둘러보기' },
    },
]

const byTitle = (tracks, title) => tracks.find((track) => track.title.toLowerCase().startsWith(title.toLowerCase())) ?? null
const firstPlayable = (tracks) => tracks.find((track) => track.previewUrl) ?? tracks[0] ?? null

// 기능 탭마다 오른쪽에 세울 곡. 리스트는 다섯 장 중 가운데(부채 맨 앞)에 Perfect(÷)
export const featurePicks = (tracks) => {
    const perfect = byTitle(tracks, 'Perfect')
    const rest = tracks.filter((track) => track !== perfect).slice(0, perfect ? 4 : 5)
    return {
        record: byTitle(tracks, 'Shivers') ?? firstPlayable(tracks),
        list: perfect ? [...rest.slice(0, 2), perfect, ...rest.slice(2)] : rest,
        community: byTitle(tracks, 'Tom and Jerry') ?? firstPlayable(tracks),
        live: byTitle(tracks, 'Superpowers') ?? tracks[0] ?? null,
    }
}

// 탭 색은 그림 맨 앞 곡 커버에서. 순위가 오기 전에는 같은 곡의 고정 커버
export const featureAccent = (panel, picks) => {
    const track = panel.key === 'list' ? picks.list[Math.floor(picks.list.length / 2)] : picks[panel.key]
    return track?.cover ?? panel.fallback
}
