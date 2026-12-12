// 서버는 제목을 꼭 받으므로 제목을 비워 두면 본문 첫 줄로 채움.
// 말줄임표를 붙이지 않아 본문 앞부분과 같은 글자로 남고, 피드는 그런 제목을 따로 보이지 않음
const DERIVED_TITLE_MAX = 60

export function titleFor(title, content) {
    const typed = title.trim()
    if (typed) return typed
    const firstLine = content.trim().split('\n')[0].trim()
    return Array.from(firstLine).slice(0, DERIVED_TITLE_MAX).join('')
}

export function showsTitle(post) {
    const title = (post.title || '').trim()
    if (!title) return false
    return !(post.content || '').trim().startsWith(title)
}
