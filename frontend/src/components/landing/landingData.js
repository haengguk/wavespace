import { ListMusic, MessagesSquare, Star, Ticket } from 'lucide-react'

// 랜딩 데이터 주소와 큐레이션. 곡·커버·미리듣기·평점·공연·세트리스트는 실제 데이터, 글과 취향 표의 이름·별점은 예시
const song = (itunesId, title, artist, genre, releaseYear, cover) => ({
    id: String(itunesId),
    itunesId,
    title,
    artist,
    genre,
    releaseYear,
    cover: `https://is1-ssl.mzstatic.com/image/thumb/${cover}/100x100bb.jpg`,
})

// 첫 방문자가 알아볼 곡으로 직접 고른 20곡(순위·차트는 낯선 곡이 섞임). 제목·아티스트는 한국에서 부르는 이름.
// 미리듣기 API가 DB에 저장된 곡만 답하므로 새 곡은 저장 여부부터 확인
export const LANDING_SONGS = [
    // 히어로 아홉 장. 첫 곡이 가운데, 다음 곡부터 오른쪽·왼쪽 번갈아
    song(1635469851, 'Hype Boy', '뉴진스', 'K-Pop', 2022, 'Music112/v4/4e/64/34/4e64344b-3ac6-c503-2c41-257a15401416/192641873096_Cover.jpg'),
    song(1468058171, 'Cruel Summer', 'Taylor Swift', 'Pop', 2019, 'Music125/v4/49/3d/ab/493dab54-f920-9043-6181-80993b8116c9/19UMGIM53909.rgb.jpg'),
    song(1494673344, '아무노래', '지코', 'K-Pop', 2020, 'Music114/v4/14/1e/87/141e87bd-a541-e26a-bc74-c586d3e68d75/ZICO_cover_4000px.jpg'),
    song(1525933492, "Don't Look Back in Anger", 'Oasis', 'Indie Rock', 1995, 'Music125/v4/34/2e/cb/342ecb17-ef19-816a-4ce5-e60b9ceec161/5051961073164.jpg'),
    song(1242155576, 'EVERYTHING', '검정치마', '인디 록', 2016, 'Music125/v4/be/ce/5c/bece5cff-2caf-6d8a-9c21-3035537d2a4d/Album_cover_1400X1400.jpg'),
    song(1146195714, 'Pink + White', 'Frank Ocean', 'R&B/Soul', 2016, 'Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg'),
    song(1490256995, '夜に駆ける', 'YOASOBI', 'J-Pop', 2019, 'Music115/v4/fe/58/79/fe58795c-1628-230a-9ffe-300c04b6627c/194491717186.jpg'),
    song(1440903439, 'Lose Yourself', 'Eminem', 'Hip-Hop/Rap', 2002, 'Music125/v4/08/23/fc/0823fcd9-cb44-695b-32bf-b3bf51d9f800/00606949351229.rgb.jpg'),
    song(1440872929, 'Wake Me Up', 'Avicii', 'House', 2013, 'Music211/v4/18/5b/1e/185b1ef5-5d97-19d8-aebf-8e29e41874ef/13UAAIM59255.rgb.jpg'),
    // 디깅 덱 다섯 장
    song(1773452221, 'APT.', '로제 & Bruno Mars', 'Pop', 2024, 'Music221/v4/2d/1a/7d/2d1a7d91-587e-0ceb-d434-327bd66d9e86/075679628312.jpg'),
    song(1440783625, 'Smells Like Teen Spirit', 'Nirvana', 'Rock', 1991, 'Music115/v4/95/fd/b9/95fdb9b2-6d2b-92a6-97f2-51c1a6d77f1a/00602527874609.rgb.jpg'),
    song(1538265741, 'Lemon', '요네즈 켄시', 'J-Pop', 2018, 'Music124/v4/6b/0f/0b/6b0f0b3d-e842-5ee1-83a8-1b12142a9dfd/dj.bpfbtyiy.jpg'),
    song(1450778317, 'TOMBOY', '혁오', 'Rock', 2017, 'Music124/v4/20/de/43/20de43fe-733e-3734-cab9-7bd787411260/Cover_HYUKOH_23.jpg'),
    song(1122773680, 'Viva La Vida', 'Coldplay', 'Alternative', 2008, 'Music115/v4/52/aa/85/52aa851f-15b7-6322-f91f-df84b15b7b19/190295978044.jpg'),
    // 마무리 띠는 끝에서 일곱 장
    song(1499378607, 'Blinding Lights', 'The Weeknd', 'R&B/Soul', 2019, 'Music125/v4/6f/bc/e6/6fbce6c4-c38c-72d8-4fd0-66cfff32f679/20UMGIM12176.rgb.jpg'),
    song(697195462, 'One More Time', 'Daft Punk', 'Dance', 2000, 'Music221/v4/fd/4a/77/fd4a77db-0ebc-d043-41a2-f32fa1bb0fb4/dj.qrikkdwj.jpg'),
    song(1440787254, 'What a Wonderful World', 'Louis Armstrong', 'Jazz', 1967, 'Music221/v4/2e/8c/2f/2e8c2f46-4148-d40d-61dc-2cc8e2493aab/12UMGIM11012.rgb.jpg'),
    song(157427932, 'Take Five', 'Dave Brubeck', 'Jazz', 1959, 'Music125/v4/c3/32/c0/c332c05b-d589-c64f-7ba4-c3633fe75e3f/mzi.uusqmfyq.jpg'),
    song(966411602, 'See You Again', 'Wiz Khalifa', 'Hip-Hop/Rap', 2015, 'Music124/v4/e6/8a/68/e68a688e-129e-cb9d-938f-bc3ee37059ae/075679930910.jpg'),
    song(1610108181, 'Love Love Love', '에픽하이', 'K-Pop', 2006, 'Music126/v4/c3/56/b2/c356b23d-6844-46a8-bbfc-1206dbfcde52/08809114102691_Cover.jpg'),
]

const SONG_IDS = LANDING_SONGS.map((item) => item.itunesId).join(',')
export const PREVIEWS_URL = `/api/music/previews/songs?ids=${SONG_IDS}`
export const RATINGS_URL = `/api/music/ratings?trackIds=${SONG_IDS}`
export const CONCERTS_URL = '/api/concerts?size=1'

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

// 장면별 곡 배분. 미리듣기가 빠진 곡 자리는 다른 곡으로 채움
const playable = (tracks) => tracks.filter((track) => track.previewUrl)

const fill = (picked, pool, size) => {
    const out = [...picked]
    for (const track of pool) {
        if (out.length >= size) break
        if (!out.includes(track)) out.push(track)
    }
    return out.slice(0, size)
}

// 히어로 무대 아홉 장. 가운데부터 오른쪽·왼쪽 번갈아(0, 1, -1, 2, -2 …) 앞 곡이 가운데
const STAGE_SIZE = 9
export const stageOffsets = (count) => Array.from({ length: count }, (_, index) => (index === 0 ? 0 : (index % 2 === 1 ? 1 : -1) * Math.ceil(index / 2)))
export const stageTracks = (tracks) => fill(playable(tracks), tracks, STAGE_SIZE)

// 디깅 덱 다섯 장. 히어로 다음 곡부터
export const DIG_SIZE = 5
export const digTracks = (tracks) => fill(playable(tracks.slice(STAGE_SIZE)), playable(tracks), DIG_SIZE)

// 마무리 띠 일곱 장. 목록 끝쪽에서
const STRIP_SIZE = 7
export const stripTracks = (tracks) => tracks.slice(-STRIP_SIZE).reverse()

// 기능 탭. 문구는 실제 기능 그대로(지어낸 수치 없음), 제목은 모두 마침표로 끝냄
export const FEATURES = [
    {
        key: 'record',
        label: '기록',
        icon: Star,
        title: '들은 날의 별점과 한 줄이 쌓입니다.',
        text: '0.5점부터 5점까지 반 개 단위로 매기고, 들은 날을 함께 남깁니다. 리뷰에는 좋아요와 댓글이 이어집니다.',
        more: { to: '/reviews', label: '리뷰 둘러보기' },
    },
    {
        key: 'list',
        label: '리스트',
        icon: ListMusic,
        title: '순위를 매기거나, 그냥 모아 두거나.',
        text: '배너 이미지를 올려 꾸미고, 아끼는 리스트는 프로필에 고정해 둡니다.',
        more: { to: '/lists', label: '리스트 둘러보기' },
    },
    {
        key: 'community',
        label: '커뮤니티',
        icon: MessagesSquare,
        title: '추천글에 붙인 곡은 바로 들어 봅니다.',
        text: '읽는 사람은 글을 떠나지 않고 30초 미리듣기로 곡을 확인합니다. 곡 없이 쓰는 자유글과 댓글로도 이야기가 이어집니다.',
        more: { to: '/community', label: '커뮤니티 둘러보기' },
    },
    {
        key: 'live',
        label: '공연',
        icon: Ticket,
        title: '다가오는 공연과 지난 세트리스트.',
        text: '국내 공연 일정은 공연예술통합전산망에서, 그날 부른 곡은 setlist.fm에서 가져와 곡 화면과 이어 둡니다.',
        more: { to: '/concerts', label: '공연 둘러보기' },
    },
]

// 기능 탭마다 오른쪽에 세울 곡. 탭 색이 서로 갈리고 공연 탭은 세트리스트가 꾸준히 올라오는 아티스트로 고름.
// 리스트는 다섯 장 중 가운데가 부채 맨 앞
const PICKS = {
    record: 1494673344,
    list: [1468058171, 1525933492, 1440783625, 1122773680, 1146195714],
    community: 1440787254,
    live: 1490256995,
}

export const featurePicks = (tracks) => {
    const pick = (itunesId) => tracks.find((track) => track.itunesId === itunesId)
    return { record: pick(PICKS.record), list: PICKS.list.map(pick), community: pick(PICKS.community), live: pick(PICKS.live) }
}

// 탭 색은 그림 맨 앞 곡 커버에서
export const featureAccent = (panel, picks) => (
    panel.key === 'list' ? picks.list[Math.floor(picks.list.length / 2)] : picks[panel.key]
).cover
