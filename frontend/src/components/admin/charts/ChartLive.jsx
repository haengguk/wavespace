// 차트를 키보드로 훑을 때 지금 칸을 낭독기에 읽어 줌. 말풍선은 낭독기에 숨겨 두므로 같은 문구를 여기에 넣음.
// 알림 영역은 늘 붙어 있어야 바뀐 글자를 읽으므로 글자만 비우고 지우지 않음
export default function ChartLive({ text }) {
    return <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{text || ''}</span>
}
