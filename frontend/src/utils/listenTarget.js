// 다이어리·나중에 듣기 항목의 target({ type, itunesId, ... })에서 이동 경로와 종류 표기를 만듦.
// 아티스트는 나중에 듣기에만 있고 이름이 title
export const targetPath = (target) => {
    if (target.type === 'ARTIST') return `/artists/${encodeURIComponent(target.title)}?id=${target.itunesId}`
    return `${target.type === 'ALBUM' ? '/albums' : '/songs'}/${target.itunesId}`
}

const TARGET_TYPE_LABEL = { SONG: '곡', ALBUM: '앨범', ARTIST: '아티스트' }

export const targetTypeLabel = (target) => TARGET_TYPE_LABEL[target.type] ?? '곡'

// '아티스트 · 곡'. 타임라인과 같은 순서이고 아티스트는 이름이 제목이라 종류만.
// 좁은 칸에서 종류만 다음 줄로 떨어지지 않도록 줄바꿈 없는 공백
export const targetSub = (target) => [target.artist, targetTypeLabel(target)].filter(Boolean).join(' ·\u00a0')
