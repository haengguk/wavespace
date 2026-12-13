// index.css의 10쌍 고대비 아바타 데이터 색(--mb-avatar-*). 이름 해시로 고정
const TONES = ['blue', 'violet', 'pink', 'orange', 'amber', 'green', 'teal', 'cyan', 'rose', 'indigo']

export function avatarTone(name) {
    let hash = 0
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) >>> 0
    }
    return TONES[hash % TONES.length]
}

// 온보딩 광원·미리보기 머리용 선명한 중간 색. 진한 글자색은 옅게 깔면 탁한 회색이 됨
const GLOWS = {
    blue: '#3b82f6',
    violet: '#8b5cf6',
    pink: '#ec4899',
    orange: '#f97316',
    amber: '#f59e0b',
    green: '#22c55e',
    teal: '#14b8a6',
    cyan: '#06b6d4',
    rose: '#f43f5e',
    indigo: '#6366f1',
}

// 아바타 바탕(옅은 색)·글자(진한 색) CSS 변수와 같은 계열의 광원 색
export const avatarColors = (name) => {
    const tone = avatarTone((name || '').trim() || '?')
    return { soft: `var(--mb-avatar-${tone})`, ink: `var(--mb-avatar-${tone}-ink)`, glow: GLOWS[tone] }
}
