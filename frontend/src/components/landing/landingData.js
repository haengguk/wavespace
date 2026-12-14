import { CalendarDays, Heart, ImagePlus, ListMusic, ListOrdered, MessageCircle, MessagesSquare, Music2, Pin, PlayCircle, Star, Ticket } from 'lucide-react'
import { contrastRatio, fromOklch, parseHex, toHex, toOklch } from '../../utils/coverTone'

// 랜딩 데이터 주소와 큐레이션. 곡·커버·미리듣기·평점·공연·세트리스트는 실제 공개 API, 글과 취향 표의 이름·별점은 예시
export const SONGS_URL = '/api/rankings?type=SONG&size=20'
export const CONCERTS_URL = '/api/concerts?size=1'
export const previewsUrl = (ids) => (ids.length > 0 ? `/api/music/previews/songs?ids=${ids.join(',')}` : null)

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

// 히어로 무대 아홉 장. 가운데부터 오른쪽·왼쪽 번갈아(0, 1, -1, 2, -2 …) 1위가 가운데
const STAGE_SIZE = 9
export const stageOffsets = (count) => Array.from({ length: count }, (_, index) => (index === 0 ? 0 : (index % 2 === 1 ? 1 : -1) * Math.ceil(index / 2)))
export const stageTracks = (tracks) => fill([], tracks, STAGE_SIZE)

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

// 기능 탭 패널 색을 정하는 곡 커버. 인기 곡 다수가 무채색 커버라 색이 갈리는 곡으로 고정
const COVERS = {
    shivers: cover('Music125/v4/c5/d8/c6/c5d8c675-63e3-6632-33db-2401eabe574d/190296491412.jpg'),
    divide: cover('Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg'),
    tomAndJerry: cover('Music221/v4/6c/ac/34/6cac34de-b0cd-d637-fcd7-c6b297dde7b3/26UM1IM34215.rgb.jpg'),
    superpowers: cover('Music126/v4/24/4f/ec/244fec58-ea20-e0b0-eea6-e06c6aff948b/23UMGIM14483.rgb.jpg'),
}

export const FEATURES = [
    {
        key: 'record',
        label: '기록',
        icon: Star,
        accent: COVERS.shivers,
        lines: ['들은 곡을,', '별점과 한 줄로', '남기세요.'],
        more: { to: '/reviews', label: '리뷰 둘러보기' },
        facts: [
            { icon: Star, text: '반 개 단위 별점으로 0.5점부터 5점까지 남깁니다.' },
            { icon: CalendarDays, text: '들은 날과 다시 들은 음악을 함께 기록합니다.' },
            { icon: MessageCircle, text: '리뷰에는 좋아요와 댓글로 이야기가 이어집니다.' },
        ],
    },
    {
        key: 'list',
        label: '리스트',
        icon: ListMusic,
        accent: COVERS.divide,
        lines: ['좋아하는 곡을 모아,', '한 장의 리스트로', '나누세요.'],
        more: { to: '/lists', label: '리스트 둘러보기' },
        facts: [
            { icon: ListOrdered, text: '순위를 매기거나 그냥 모아 둘 수 있습니다.' },
            { icon: ImagePlus, text: '배너 이미지를 올려 리스트를 꾸밉니다.' },
            { icon: Pin, text: '아끼는 리스트는 프로필에 고정합니다.' },
        ],
    },
    {
        key: 'community',
        label: '커뮤니티',
        icon: MessagesSquare,
        accent: COVERS.tomAndJerry,
        lines: ['곡을 붙여,', '추천하고', '이야기하세요.'],
        more: { to: '/community', label: '커뮤니티 둘러보기' },
        facts: [
            { icon: Music2, text: '추천글에 곡을 붙이면 바로 30초 미리듣기가 됩니다.' },
            { icon: MessagesSquare, text: '자유글로 음악 이야기를 나눕니다.' },
            { icon: Heart, text: '댓글과 좋아요로 대화가 이어집니다.' },
        ],
    },
    {
        key: 'live',
        label: '공연',
        icon: Ticket,
        accent: COVERS.superpowers,
        lines: ['좋아하는 아티스트의', '무대까지', '따라가세요.'],
        more: { to: '/concerts', label: '공연 둘러보기' },
        facts: [
            { icon: CalendarDays, text: '공연예술통합전산망의 국내 공연 일정을 봅니다.' },
            { icon: ListMusic, text: 'setlist.fm 세트리스트로 그날 부른 곡을 확인합니다.' },
            { icon: PlayCircle, text: '세트리스트의 곡을 그 자리에서 미리 듣습니다.' },
        ],
    },
]

const PANEL_BG = parseHex('#f5f5f7')

// 패널 제목 첫 줄 색. 커버 머리 색이 회색 타일 위에서 4.5:1에 못 미치면 같은 색조로 어둡게
export function accentInk(hex) {
    let rgb = parseHex(hex)
    let { L, C, h } = toOklch(rgb)
    for (let step = 0; step < 30 && contrastRatio(rgb, PANEL_BG) < 4.5; step += 1) {
        L = Math.max(0, L - 0.03)
        rgb = fromOklch({ L, C, h })
    }
    return toHex(rgb)
}
