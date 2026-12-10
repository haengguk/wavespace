import api from './axios'

const listenLaterPath = (type, itunesId) => `/api/users/me/listen-later/${type.toLowerCase()}/${itunesId}`

export const addListenLater = (type, itunesId) => api.put(listenLaterPath(type, itunesId))

export const removeListenLater = (type, itunesId) => api.delete(listenLaterPath(type, itunesId))

export const createListen = (payload) => api.post('/api/listens', payload).then((response) => response.data)

export const updateListen = (id, payload) => api.put(`/api/listens/${id}`, payload).then((response) => response.data)

export const deleteListen = (id) => api.delete(`/api/listens/${id}`)

// 기록을 남긴 직후 띄울 토스트. 나중에 듣기에서 빠졌으면 함께 알림
export const listenSavedToast = (result) => ({
    message: result?.removedFromListenLater
        ? '들은 기록에 남겼습니다. 나중에 듣기에서도 뺐습니다.'
        : '들은 기록에 남겼습니다.',
    action: { label: '들은 기록 보기', to: '/profile', state: { tab: 'diary' } },
})
