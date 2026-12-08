import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { Avatar, Card, FIELD_CLASS } from '../ui'
import { StepFrame } from './OnboardingLayout'

const MAX_BIO = 200
const FIELD = `mt-2 ${FIELD_CLASS}`

export default function StepProfile({ me, updateMe, saveRef, dirtyRef }) {
    const [bio, setBio] = useState(me.bio || '')

    useEffect(() => {
        if (dirtyRef) dirtyRef.current = bio !== (me.bio || '')
        saveRef.current = async () => {
            if (bio === (me.bio || '')) return
            const response = await api.put('/api/users/me', { bio })
            updateMe({ bio: response.data.bio || '' })
        }
        return () => {
            saveRef.current = null
            if (dirtyRef) dirtyRef.current = false
        }
    })

    return (
        <StepFrame title="어떻게 소개하시겠습니까?" description="프로필에 보이는 한 줄 소개입니다. 언제든 바꿀 수 있습니다.">
            <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-4">
                    <Avatar name={me.username} path={me.avatarPath} size={96} />
                    <p className="min-w-0 truncate text-lg font-semibold text-mb-text-2">@{me.username}</p>
                </div>

                <label htmlFor="onboarding-username" className="mt-6 block text-title font-semibold">사용자 이름</label>
                <input
                    id="onboarding-username"
                    type="text"
                    value={me.username}
                    readOnly
                    aria-describedby="onboarding-username-help"
                    className={`${FIELD} h-11 bg-mb-surface-2 text-mb-text-2`}
                />
                <p id="onboarding-username-help" className="mt-1 text-sm text-mb-text-2">리뷰와 댓글에 보이는 이름입니다. 프로필 수정에서 바꿀 수 있습니다.</p>

                <label htmlFor="onboarding-bio" className="mt-5 block text-title font-semibold">한 줄 소개</label>
                <textarea
                    id="onboarding-bio"
                    rows={2}
                    value={bio}
                    maxLength={MAX_BIO}
                    onChange={(event) => setBio(event.target.value)}
                    placeholder="요즘 자주 듣는 음악이나 좋아하는 장르를 적어 보세요"
                    className={`${FIELD} resize-none py-2 leading-relaxed`}
                />
                <p className="mt-1 text-right text-sm text-mb-text-2">{bio.length} / {MAX_BIO}</p>
            </Card>
        </StepFrame>
    )
}
