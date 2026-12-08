// 시작·[한 번 더] 버튼이 사라지면 포커스가 body로 빠지므로 새로 그린 영역으로 이동. 스크롤은 그대로.
// ref 콜백으로 쓰며 함수가 모듈 상수라 처음 붙을 때 한 번만 호출
export const focusOnMount = (node) => {
    node?.focus({ preventScroll: true })
}
