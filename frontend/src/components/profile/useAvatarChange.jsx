import { useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { mediaEnabled } from '../../utils/media'
import AvatarActionDialog from './AvatarActionDialog'
import AvatarCropDialog from './AvatarCropDialog'

// 서버 검사 기준(한 변 64px 이상)과 같게. 원본은 브라우저가 줄여 보내므로 넉넉히 받되 너무 큰 파일은 열기 전에 거름
const MIN_SIDE = 64
const MAX_SOURCE_BYTES = 20 * 1024 * 1024

// 브라우저가 열 수 있는 형식인지는 실제로 디코드해 봐야 앎(Windows Chrome의 HEIC 등)
function loadImage(src) {
    const image = new Image()
    image.decoding = 'async'
    image.src = src
    return image.decode().then(() => image)
}

// 프로필 홈과 프로필 수정이 함께 쓰는 사진 바꾸기 흐름.
// 사진이 있으면 업로드·삭제를 고르는 창을, 없으면 바로 파일 선택을 엶. 숨긴 입력칸과 창은 elements로 그림.
// 안내 문구를 둘 자리가 없는 화면은 errorAsToast로 토스트 안내
export default function useAvatarChange({ avatarPath, onChanged, errorAsToast = false }) {
    const { updateUser } = useAuth()
    const toast = useToast()
    const inputRef = useRef(null)
    const [menuOpen, setMenuOpen] = useState(false)
    const [crop, setCrop] = useState(null)
    const [removing, setRemoving] = useState(false)
    const [inlineError, setInlineError] = useState('')
    const setError = (message) => {
        if (errorAsToast && message) toast(message, { tone: 'error' })
        else setInlineError(message)
    }

    // 자르기를 닫거나 다른 사진을 고르면 이전 미리보기 주소 해제
    useEffect(() => () => {
        if (crop) URL.revokeObjectURL(crop.src)
    }, [crop])

    const pickFile = () => {
        setError('')
        inputRef.current?.click()
    }

    const start = () => {
        if (avatarPath) setMenuOpen(true)
        else pickFile()
    }

    const applyChange = (path) => {
        onChanged(path)
        updateUser({ avatarPath: path })
    }

    const handleFile = async (event) => {
        const file = event.target.files?.[0]
        // 같은 파일을 다시 골라도 change가 일어나도록 비움
        event.target.value = ''
        if (!file) return
        if (!file.type.startsWith('image/')) {
            setError('사진 파일만 올릴 수 있습니다.')
            return
        }
        if (file.size > MAX_SOURCE_BYTES) {
            setError('20MB 이하 사진만 열 수 있습니다.')
            return
        }
        const src = URL.createObjectURL(file)
        try {
            const image = await loadImage(src)
            if (Math.min(image.naturalWidth, image.naturalHeight) < MIN_SIDE) {
                URL.revokeObjectURL(src)
                setError(`가로·세로가 ${MIN_SIDE}px 이상인 사진을 골라 주세요.`)
                return
            }
            setCrop({ image, src })
        } catch {
            URL.revokeObjectURL(src)
            setError('이 사진 형식은 열 수 없습니다. JPG나 PNG로 올려 주세요.')
        }
    }

    const handleSaved = (path) => {
        setCrop(null)
        applyChange(path)
        toast('프로필 사진을 변경했습니다.')
    }

    const remove = async () => {
        setRemoving(true)
        setError('')
        try {
            await api.delete('/api/users/me/avatar')
            setMenuOpen(false)
            applyChange(null)
            toast('프로필 사진을 삭제했습니다.')
        } catch (removeError) {
            logError('프로필 사진을 삭제하지 못했습니다.', removeError)
            setMenuOpen(false)
            setError(removeError.response?.data?.message || '사진을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setRemoving(false)
        }
    }

    const elements = mediaEnabled ? (
        <>
            <input
                ref={inputRef}
                type="file"
                accept="image/*"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFile}
                className="sr-only"
            />
            {menuOpen && (
                <AvatarActionDialog
                    removing={removing}
                    onUpload={() => {
                        setMenuOpen(false)
                        pickFile()
                    }}
                    onRemove={remove}
                    onCancel={() => setMenuOpen(false)}
                />
            )}
            {crop && (
                <AvatarCropDialog
                    image={crop.image}
                    src={crop.src}
                    onCancel={() => setCrop(null)}
                    onSaved={handleSaved}
                />
            )}
        </>
    ) : null

    return { enabled: mediaEnabled, start, pickFile, error: inlineError, elements }
}
