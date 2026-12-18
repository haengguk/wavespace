// index.css의 10쌍 고대비 아바타 데이터 색(--mb-avatar-*). 이름 해시로 고정
const TONES = ['blue', 'violet', 'pink', 'orange', 'amber', 'green', 'teal', 'cyan', 'rose', 'indigo']

export function avatarTone(name) {
    let hash = 0
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) >>> 0
    }
    return TONES[hash % TONES.length]
}
