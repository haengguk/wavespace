import { useEffect, useState } from 'react'
import { Music } from 'lucide-react'
import api from '../../api/axios'
import useMediaQuery from '../../hooks/useMediaQuery'
import { avatarColors } from '../../utils/avatarTone'
import { Avatar, SOFT_FIELD_CLASS } from '../ui'
import { StepHeading, StepSkip } from './OnboardingLayout'

const MAX_BIO = 200
const PICK_SLOTS = 4
// 입력칸이 첫 화면에 들도록 미리보기를 줄이는 폭·높이. 가로로 넓고 낮은 화면(200% 확대, 가로로 든 휴대폰)은 두 칸으로
const COMPACT_QUERY = '(max-width: 389px), (max-height: 500px)'
const SPLIT_QUERY = '(min-width: 1024px), (min-width: 640px) and (max-height: 500px)'

// 실제 프로필 색 머리를 줄인 카드. 머리는 아바타 색에서 이어지는 옅은 그라데이션, 소개는 입력하는 대로 바로 반영.
// compact는 낮은 머리 + 아바타 옆 이름 + 소개 두 줄로 높이를 절반 남짓으로 줄인 모양
function ProfilePreview({ me, bio, compact }) {
    const { soft, glow } = avatarColors(me.username)
    const text = bio.trim()
    return (
        <figure aria-label="내 프로필 미리보기" className="mx-auto w-full max-w-[400px] overflow-hidden rounded-[24px] bg-mb-surface shadow-[0_24px_60px_-28px_rgba(17,17,17,0.35)] ring-1 ring-black/[0.06]">
            <div
                className={compact ? 'h-12' : 'h-20 sm:h-32'}
                style={{ backgroundImage: `linear-gradient(135deg, ${soft} 0%, color-mix(in srgb, ${glow} 55%, ${soft}) 100%)` }}
            />
            <div className={compact ? 'px-5 pb-4' : 'px-6 pb-6'}>
                <div className={compact ? 'flex items-end gap-2.5' : ''}>
                    {/* 아바타 자체 안쪽 윤곽과 겹치지 않도록 흰 테두리는 감싼 칸이 가짐 */}
                    <span className={`inline-flex shrink-0 rounded-full bg-mb-surface p-1 ${compact ? '-mt-7' : '-mt-12'}`}>
                        <Avatar name={me.username} path={me.avatarPath} size={compact ? 56 : 80} />
                    </span>
                    <p className={`min-w-0 truncate text-xl font-bold leading-snug text-mb-text ${compact ? 'pb-0.5' : 'mt-2'}`}>{me.username}</p>
                </div>
                <p className={`whitespace-pre-wrap break-words text-body leading-relaxed ${compact ? 'mt-1.5 line-clamp-2 min-h-[3.05rem]' : 'mt-2 line-clamp-3 min-h-[3.25rem] sm:min-h-[4.875rem]'} ${text ? 'text-mb-text' : 'text-mb-text-2'}`}>
                    {text || '한 줄 소개가 여기에 보입니다.'}
                </p>
                {/* 휴대폰은 입력칸이 첫 화면에 들도록 최애 칸 생략 */}
                <div className={`mt-4 hidden border-t border-mb-border pt-4 ${compact ? '' : 'sm:block'}`}>
                    <p className="text-sm font-semibold text-mb-text-2">최애</p>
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

export default function StepProfile({ me, updateMe, saveRef, dirtyRef, onSkip }) {
    const [bio, setBio] = useState(me.bio || '')
    const compact = useMediaQuery(COMPACT_QUERY)
    const split = useMediaQuery(SPLIT_QUERY)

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

    // split은 왼쪽 제목·입력, 오른쪽 미리보기. 그 밖은 제목 → 미리보기 → 입력 순
    return (
        <div className={`grid ${split ? `grid-cols-2 grid-rows-[auto_1fr] ${compact ? 'gap-x-8 gap-y-5' : 'gap-x-16 gap-y-8'}` : `grid-cols-1 ${compact ? 'gap-5' : 'gap-6 sm:gap-8'}`}`}>
            <div className={split ? 'col-start-1 row-start-1' : ''}>
                <StepHeading title="한 줄로 자신을 소개해 주세요" description="프로필에 보이며 언제든 바꿀 수 있습니다." />
            </div>
            <div className={split ? 'col-start-2 row-span-2 row-start-1' : ''}>
                <ProfilePreview me={me} bio={bio} compact={compact} />
            </div>
            <div className={split ? 'col-start-1 row-start-2' : ''}>
                <div className="flex items-center justify-between gap-3">
                    <label htmlFor="onboarding-bio" className="text-sm font-semibold text-mb-text-2">한 줄 소개</label>
                    <StepSkip onSkip={onSkip} hidden={bio !== (me.bio || '')} />
                </div>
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
