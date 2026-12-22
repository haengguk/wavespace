import api from './axios'

// 이미 쓴 글을 공지로 올리거나 내림. 관리자가 직접 쓴 글만 가능
export function changeNotice(postId, on) {
    const url = `/api/admin/posts/${postId}/notice`
    return on ? api.put(url) : api.delete(url)
}

export const NOTICE_UP = '공지로 올렸습니다.'
export const NOTICE_DOWN = '공지에서 내렸습니다.'
export const NOTICE_FAILED = '공지를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.'
