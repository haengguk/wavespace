import { addListenLater, removeListenLater } from '../api/listens'
import { useToast } from '../context/toastState'
import { logError } from '../utils/logError'
import useToggleQueue from './useToggleQueue'

const failedText = () => '나중에 듣기에 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.'

// 나중에 듣기 단추. show(next)로 화면을 먼저 바꾸고, 마지막 상태가 저장되면 한 번만 알림.
// onError는 되돌린 뒤 보일 문구를 받음. failed(next)는 서버 사유가 없을 때의 문구
export default function useListenLater({ type, itunesId, on, show, onError, added = '나중에 듣기에 담았습니다.', failed = failedText }) {
    const press = useToggleQueue()
    const toast = useToast()

    return async () => {
        onError('')
        const result = await press(`${type}:${itunesId}`, {
            on,
            show,
            send: async (next) => {
                await (next ? addListenLater : removeListenLater)(type, itunesId)
            },
        })
        if (!result) return
        if (result.error) {
            logError('나중에 듣기를 바꾸지 못했습니다.', result.error)
            if (result.reverted) onError(result.error.response?.data?.message || failed(!result.on))
            return
        }
        if (result.on === on) return
        if (result.on) toast(added, { action: { label: '나중에 듣기 보기', to: '/profile', state: { tab: 'listenLater' } } })
        else toast('나중에 듣기에서 뺐습니다.')
    }
}
