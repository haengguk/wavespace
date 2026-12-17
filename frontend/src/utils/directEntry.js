// 주소로 바로 들어와 앱 안에 돌아갈 기록이 없는 화면인지. '뒤로'는 이때 목록으로 보냄.
// 첫 기록의 key는 'default'지만 기록을 바꾸면(replace) 달라지므로 그 뒤로는 state의 direct로 확인
export const isDirectEntry = (location) => location.key === 'default' || Boolean(location.state?.direct)

// 같은 화면에서 지금 기록을 바꿀 때(replace) 넘길 state. 있던 값은 그대로 두고, 바로 들어온 경우에만 그 사실을 더함
export const replacedState = (location) => (
    isDirectEntry(location) ? { ...location.state, direct: true } : location.state
)
