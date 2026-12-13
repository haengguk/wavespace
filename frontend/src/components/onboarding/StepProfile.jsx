import { useEffect, useState } from 'react'
import { Music } from 'lucide-react'
import api from '../../api/axios'
import { avatarColors } from '../../utils/avatarTone'
import { Avatar, SOFT_FIELD_CLASS } from '../ui'
import { StepHeading } from './OnboardingLayout'

const MAX_BIO = 200
const PICK_SLOTS = 4

// 실제 프로필 색 머리를 줄인 카드. 머리는 아바타 색에서 이어지는 옅은 그라데이션, 소개는 입력하는 대로 바로 반영
function ProfilePreview({ me, bio }) {
    const { soft, glow } = avatarColors(me.username)
    const text = bio.trim()
    return (
        <figure aria-label="내 프로필 미리보기" className="mx-auto w-full max-w-[400px] overflow-hidden rounded-[24px] bg-mb-surface shadow-[0_24px_60px_-28px_rgba(17,17,17,0.35)] ring-1 ring-black/[0.06]">
            <div
                className="h-20 sm:h-32"
                style={{ backgroundImage: `linear-gradient(135deg, ${soft} 0%, color-mix(in srgb, ${glow} 55%, ${soft}) 100%)` }}
            />
            <div className="px-6 pb-6">
                {/* 아바타 자체 안쪽 윤곽과 겹치지 않도록 흰 테두리는 감싼 칸이 가짐 */}
                <span className="-mt-12 inline-flex rounded-full bg-mb-surface p-1">
                    <Avatar name={me.username} path={me.avatarPath} size={80} />
                </span>
                <p className="mt-2 truncate text-xl font-bold leading-snug text-mb-text">{me.username}</p>
                <p className={`mt-2 line-clamp-3 min-h-[3.25rem] whitespace-pre-wrap sm:min-h-[4.875rem] break-words text-body leading-relaxed ${text ? 'text-mb-text' : 'text-mb-text-2'}`}>
                    {text || '한 줄 소개가 여기에 보입니다.'}
                </p>
                {/* 휴대폰은 입력칸이 첫 화면에 들도록 최애 칸 생략 */}
                <div className="mt-4 hidden border-t border-mb-border pt-4 sm:block">
                    <p className="text-sm font-semibold text-mb-text-2">최애 4곡</p>
                    <ul aria-hidden="true" className="mt-2.5 grid grid-cols-4 gap-2">
                        {Array.from({ length: PICK_SLOTS }, (_, index) => (
                            <li key={index} className="flex aspect-square items-center justify-center rounded-lg bg-mb-surface-2 text-mb-text-2">
                                <Music className="h-5 w-5" />
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </figure>
    )
}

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

    // 1024px 이상은 왼쪽 제목·입력, 오른쪽 미리보기. 미만은 제목 → 미리보기 → 입력 순
    return (
        <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-16 lg:gap-y-8">
            <div className="lg:col-start-1 lg:row-start-1">
                <StepHeading title="어떻게 소개하시겠습니까?" description="프로필에 보이는 한 줄 소개입니다. 언제든 바꿀 수 있습니다." />
            </div>
            <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
                <ProfilePreview me={me} bio={bio} />
            </div>
            <div className="lg:col-start-1 lg:row-start-2">
                <label htmlFor="onboarding-bio" className="mb-1.5 block text-sm font-semibold text-mb-text-2">한 줄 소개</label>
                <textarea
                    id="onboarding-bio"
                    rows={3}
                    value={bio}
                    maxLength={MAX_BIO}
                    onChange={(event) => setBio(event.target.value)}
                    placeholder="요즘 자주 듣는 음악이나 좋아하는 장르를 적어 보세요"
                    className={`${SOFT_FIELD_CLASS} resize-none py-2.5 leading-relaxed`}
                />
                <p className="mt-2 text-right text-sm tabular-nums text-mb-text-2">{bio.length}/{MAX_BIO}</p>
            </div>
        </div>
    )
}
