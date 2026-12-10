import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import useUnsavedGuard from '../../hooks/useUnsavedGuard'
import UnsavedDialog from '../content/UnsavedDialog'
import { Button, Card, ErrorNotice, FIELD_CLASS } from '../ui'
import {
    LOGIN_ID_HINT,
    PASSWORD_HINT,
    normalizeLoginId,
    validateLoginId,
    validatePassword,
} from '../../utils/credentialRules'
import { logError } from '../../utils/logError'
import { REAUTH_REQUIRED_MESSAGE, isReauthRequired, reauthErrorMessage } from '../../utils/reauth'
import EmailSettings from './EmailSettings'
import IdentitySettings from './IdentitySettings'
import LogoutEverywhereDialog from './LogoutEverywhereDialog'
import ProfileBanner from './ProfileBanner'
import ReauthBlock from './ReauthBlock'

const FIELD = `mt-2 h-11 ${FIELD_CLASS}`
// 라벨을 안에 둔 둥근 입력 상자. 포커스 표시는 바깥 상자 한 겹만. 전역 :focus-visible 고리를 이기도록 안쪽은 focus-visible 변형까지 끔
const BOX_INPUT = 'mt-0.5 block w-full border-0 bg-transparent p-0 text-base text-mb-text outline-none placeholder:text-mb-text-2 focus:outline-none focus:ring-0 focus-visible:outline-none disabled:cursor-not-allowed md:text-body'

function FieldBox({ id, label, disabled = false, className = '', children }) {
    return (
        <div className={`rounded-xl border border-mb-input-border bg-mb-surface px-4 pb-2.5 pt-2 transition-colors focus-within:border-mb-accent focus-within:ring-1 focus-within:ring-mb-accent ${disabled ? 'opacity-50' : ''} ${className}`}>
            <label htmlFor={id} className="block text-sm text-mb-text-2">{label}</label>
            {children}
        </div>
    )
}

export default function ProfileSettings({
    bio: savedBio,
    username,
    avatarPath,
    loginId,
    usernameChangeableAt,
    email,
    emailVerified,
    hasPassword,
    linkedProviders,
    onSaved,
    onAvatarChanged,
    onUsernameChanged,
    onEmailChanged,
    onAccountChanged,
    reauthReturn = null,
}) {
    const navigate = useNavigate()
    const { logout, logoutEverywhere } = useAuth()
    const toast = useToast()

    const [bio, setBio] = useState(savedBio)
    const [currentPassword, setCurrentPassword] = useState('')
    const [password, setPassword] = useState('')
    const [passwordConfirm, setPasswordConfirm] = useState('')
    const [newLoginId, setNewLoginId] = useState('')
    const [savingBio, setSavingBio] = useState(false)
    const [bioError, setBioError] = useState('')
    const [savingPassword, setSavingPassword] = useState(false)
    const [passwordError, setPasswordError] = useState('')

    const [logoutAllOpen, setLogoutAllOpen] = useState(false)
    // 소셜 전용 계정은 비밀번호를 처음 설정할 때 로그인에 쓸 아이디도 함께 정함
    const needsLoginId = !hasPassword && !loginId

    // 소개나 비밀번호 입력 중 저장하지 않고 이탈할 때 확인
    const bioDirty = bio.trim() !== (savedBio || '').trim()
    const passwordDirty = Boolean(currentPassword || password || passwordConfirm || newLoginId)
    const { pending: unsavedPending, confirmLeave, stay } = useUnsavedGuard(
        (bioDirty || passwordDirty) && !savingBio && !savingPassword,
    )

    // 비밀번호 없는 계정의 본인 확인. 서버 기록은 회원당 하나라 세 칸이 같은 확인 상태를 나눠 씀
    const socialOnly = !hasPassword
    const returned = socialOnly && reauthReturn ? reauthReturn : null
    // 돌아온 칸을 모르면(저장소 사용 불가) 첫 칸인 비밀번호 설정에 결과 표시
    const returnedSection = returned ? returned.section ?? 'password' : null
    const [reauthConfirmed, setReauthConfirmed] = useState(returned?.result === 'ok')
    const [reauthNotice, setReauthNotice] = useState(() => (
        returned && returned.result !== 'ok'
            ? { section: returnedSection, text: reauthErrorMessage(returned.result) }
            : { section: null, text: '' }
    ))
    const reauthErrorFor = (section) => (reauthNotice.section === section ? reauthNotice.text : '')
    // 10분이 지났거나 서버가 다시 시작돼 기록이 사라진 경우
    const requireReauth = (section) => {
        setReauthConfirmed(false)
        setReauthNotice({ section, text: REAUTH_REQUIRED_MESSAGE })
    }
    const consumeReauth = () => {
        setReauthConfirmed(false)
        setReauthNotice({ section: null, text: '' })
    }
    const passwordLocked = socialOnly && !reauthConfirmed

    const [withdrawOpen, setWithdrawOpen] = useState(returnedSection === 'withdraw')
    const [withdrawPassword, setWithdrawPassword] = useState('')
    const [withdrawError, setWithdrawError] = useState('')
    const [withdrawing, setWithdrawing] = useState(false)

    const handleSaveBio = async (event) => {
        event.preventDefault()
        setBioError('')
        setSavingBio(true)
        try {
            const response = await api.put('/api/users/me', { bio: bio.trim() })
            const nextBio = response.data.bio || ''
            setBio(nextBio)
            onSaved(nextBio)
            toast('소개를 저장했습니다.')
        } catch (error) {
            logError('프로필 소개 수정에 실패했습니다.', error)
            setBioError(error.response?.data?.message || '소개를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setSavingBio(false)
        }
    }

    const handleSavePassword = async (event) => {
        event.preventDefault()
        setPasswordError('')

        if (passwordLocked) {
            requireReauth('password')
            return
        }
        if (hasPassword && !currentPassword) {
            setPasswordError('현재 비밀번호를 입력해 주세요.')
            return
        }
        if (!password) {
            setPasswordError('새 비밀번호를 입력해 주세요.')
            return
        }
        if (password !== passwordConfirm) {
            setPasswordError('새 비밀번호가 서로 일치하지 않습니다.')
            return
        }
        const validationError = validatePassword(password)
        if (validationError) {
            setPasswordError(validationError)
            return
        }
        const loginIdError = needsLoginId ? validateLoginId(newLoginId) : ''
        if (loginIdError) {
            setPasswordError(loginIdError)
            document.getElementById('profile-login-id')?.focus()
            return
        }

        setSavingPassword(true)
        try {
            await api.put('/api/users/me', {
                bio: (savedBio || '').trim(),
                currentPassword: hasPassword ? currentPassword : undefined,
                password,
                loginId: needsLoginId ? newLoginId : undefined,
            })
            setCurrentPassword('')
            setPassword('')
            setPasswordConfirm('')
            setNewLoginId('')
            // 비밀번호를 바꾸거나 처음 설정하면 서버가 이 기기를 포함한 모든 로그인 유지를 끊으므로 다시 로그인.
            // 로그인 화면 이동은 보호 라우트가 맡고, 사유만 넘김
            logout(hasPassword ? 'passwordChanged' : 'passwordSet')
        } catch (error) {
            logError('비밀번호 변경에 실패했습니다.', error)
            if (isReauthRequired(error)) {
                requireReauth('password')
                return
            }
            setPasswordError(error.response?.data?.message || '비밀번호를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setSavingPassword(false)
        }
    }

    const closeWithdraw = () => {
        setWithdrawOpen(false)
        setWithdrawPassword('')
        setWithdrawError('')
    }

    const handleWithdraw = async (event) => {
        event.preventDefault()
        if (hasPassword && !withdrawPassword) {
            setWithdrawError('현재 비밀번호를 입력해 주세요.')
            return
        }
        if (socialOnly && !reauthConfirmed) {
            requireReauth('withdraw')
            return
        }

        setWithdrawing(true)
        setWithdrawError('')
        try {
            await api.post('/api/users/me/withdrawal', hasPassword ? { currentPassword: withdrawPassword } : {})
            logout()
            navigate('/', { replace: true })
        } catch (error) {
            logError('회원 탈퇴에 실패했습니다.', error)
            setWithdrawing(false)
            if (isReauthRequired(error)) {
                setWithdrawError('')
                requireReauth('withdraw')
                return
            }
            setWithdrawError(error.response?.data?.message || '회원 탈퇴를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setWithdrawing(false)
        }
    }

    return (
        <div className="space-y-6">
            <section aria-label="프로필" className="rounded-lg border border-mb-border/80 bg-mb-surface p-4 sm:p-6">
                <ProfileBanner
                    username={username}
                    loginId={loginId}
                    avatarPath={avatarPath}
                    usernameChangeableAt={usernameChangeableAt}
                    onAvatarChanged={onAvatarChanged}
                    onUsernameChanged={onUsernameChanged}
                />

                <form onSubmit={handleSaveBio} className="mt-6">
                    <FieldBox id="profile-bio" label="소개">
                        <textarea
                            id="profile-bio"
                            value={bio}
                            onChange={(event) => setBio(event.target.value)}
                            maxLength={200}
                            rows={3}
                            className={`${BOX_INPUT} resize-none leading-relaxed`}
                            placeholder="나를 표현하는 소개를 입력하세요."
                        />
                    </FieldBox>
                    <p className="mt-1 text-right text-sm text-mb-text-2">{bio.length}/200</p>
                    <ErrorNotice className="mt-2">{bioError}</ErrorNotice>
                    <div className="mt-4 flex justify-end">
                        <Button type="submit" loading={savingBio}>{savingBio ? '저장 중' : '소개 저장'}</Button>
                    </div>
                </form>

                <form onSubmit={handleSavePassword} className="mt-6 border-t border-mb-border pt-6">
                    <fieldset>
                        <legend className="text-title font-semibold">{hasPassword ? '비밀번호 변경' : '비밀번호 설정'}</legend>
                        <p className="mt-1 text-sm text-mb-text-2">
                            {hasPassword
                                ? '변경하면 모든 기기에서 로그아웃됩니다.'
                                : needsLoginId
                                    ? '로그인에 쓸 아이디와 비밀번호를 정하면 소셜 계정 없이도 로그인할 수 있습니다. 설정하면 모든 기기에서 로그아웃됩니다.'
                                    : '설정하면 아이디와 비밀번호로도 로그인할 수 있습니다. 설정하면 모든 기기에서 로그아웃됩니다.'}
                        </p>
                        {socialOnly && (
                            <div className="mt-3">
                                <ReauthBlock
                                    section="password"
                                    linked={linkedProviders}
                                    confirmed={reauthConfirmed}
                                    error={reauthErrorFor('password')}
                                    action="설정하기"
                                    focusOnMount={returnedSection === 'password'}
                                />
                            </div>
                        )}
                        {needsLoginId && (
                            <>
                                <FieldBox id="profile-login-id" label="아이디" disabled={passwordLocked} className="mt-3">
                                    <input
                                        id="profile-login-id"
                                        type="text"
                                        disabled={passwordLocked}
                                        value={newLoginId}
                                        onChange={(event) => setNewLoginId(normalizeLoginId(event.target.value))}
                                        className={BOX_INPUT}
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        aria-describedby="profile-login-id-hint"
                                    />
                                </FieldBox>
                                <p id="profile-login-id-hint" className="mt-1 text-sm text-mb-text-2">
                                    다른 사람에게 보이지 않으며 나중에 바꿀 수 없습니다. {LOGIN_ID_HINT}
                                </p>
                            </>
                        )}
                        {hasPassword && (
                            <FieldBox id="profile-current-password" label="현재 비밀번호" className="mt-3">
                                <input
                                    id="profile-current-password"
                                    type="password"
                                    value={currentPassword}
                                    onChange={(event) => setCurrentPassword(event.target.value)}
                                    className={BOX_INPUT}
                                    autoComplete="current-password"
                                />
                            </FieldBox>
                        )}
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <FieldBox id="profile-new-password" label="새 비밀번호" disabled={passwordLocked}>
                                    <input
                                        id="profile-new-password"
                                        type="password"
                                        disabled={passwordLocked}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        className={BOX_INPUT}
                                        autoComplete="new-password"
                                        aria-describedby="profile-new-password-hint"
                                    />
                                </FieldBox>
                                <p id="profile-new-password-hint" className="mt-1 text-sm text-mb-text-2">{PASSWORD_HINT}</p>
                            </div>
                            <FieldBox id="profile-confirm-password" label="새 비밀번호 확인" disabled={passwordLocked} className="self-start">
                                <input
                                    id="profile-confirm-password"
                                    type="password"
                                    disabled={passwordLocked}
                                    value={passwordConfirm}
                                    onChange={(event) => setPasswordConfirm(event.target.value)}
                                    className={BOX_INPUT}
                                    autoComplete="new-password"
                                />
                            </FieldBox>
                        </div>
                    </fieldset>

                    <ErrorNotice className="mt-3">{passwordError}</ErrorNotice>

                    <div className="mt-5 flex justify-end">
                        <Button type="submit" loading={savingPassword} disabled={passwordLocked}>
                            {savingPassword ? '저장 중' : hasPassword ? '비밀번호 변경' : '비밀번호 설정'}
                        </Button>
                    </div>
                </form>
            </section>

            <IdentitySettings linked={linkedProviders} hasPassword={hasPassword} onChanged={onAccountChanged} />

            <EmailSettings
                email={email}
                verified={emailVerified}
                onChanged={onEmailChanged}
                reauth={socialOnly ? {
                    linked: linkedProviders,
                    confirmed: reauthConfirmed,
                    error: reauthErrorFor('email'),
                    returned: returnedSection === 'email',
                    onRequired: () => requireReauth('email'),
                    onConsumed: consumeReauth,
                } : null}
            />

            <Card className="p-5">
                <h2 className="text-xl font-semibold">로그인 유지</h2>
                <p className="mt-2 text-sm leading-relaxed text-mb-text-2">
                    이 기기는 로그인한 채로 최대 30일 유지됩니다. 공용 기기에서 로그인했거나 기기를 잃어버렸다면
                    모든 기기에서 로그아웃해 로그인 유지를 끊을 수 있습니다.
                </p>
                <Button variant="secondary" className="mt-4" onClick={() => setLogoutAllOpen(true)}>모든 기기에서 로그아웃</Button>
            </Card>

            <Card className="p-5">
                <h2 className="text-xl font-semibold text-mb-danger">회원 탈퇴</h2>
                <p className="mt-2 text-sm leading-relaxed text-mb-text-2">
                    탈퇴하면 좋아요, 들은 기록, 나중에 듣기, 디깅에서 담은 곡과 디깅 기록이 삭제되고 같은 계정으로 다시 로그인할 수 없습니다.
                    작성한 리뷰, 게시글, 댓글은 &lsquo;탈퇴한 사용자&rsquo;로 표시되어 남습니다.
                </p>

                {withdrawOpen ? (
                    <form onSubmit={handleWithdraw} className="mt-4">
                        {hasPassword ? (
                            <>
                                <label htmlFor="withdraw-password" className="block text-title font-semibold">현재 비밀번호</label>
                                <input
                                    id="withdraw-password"
                                    type="password"
                                    autoFocus
                                    value={withdrawPassword}
                                    onChange={(event) => setWithdrawPassword(event.target.value)}
                                    className={FIELD}
                                    autoComplete="current-password"
                                />
                            </>
                        ) : (
                            <>
                                <p className="text-title font-semibold">탈퇴하면 되돌릴 수 없습니다.</p>
                                <div className="mt-3">
                                    <ReauthBlock
                                        section="withdraw"
                                        linked={linkedProviders}
                                        confirmed={reauthConfirmed}
                                        error={reauthErrorFor('withdraw')}
                                        action="탈퇴하기"
                                        doneHint="10분 안에 탈퇴를 마쳐 주세요."
                                        focusOnMount={returnedSection === 'withdraw'}
                                    />
                                </div>
                            </>
                        )}
                        <ErrorNotice className="mt-3">{withdrawError}</ErrorNotice>
                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="secondary" onClick={closeWithdraw} disabled={withdrawing}>취소</Button>
                            <Button type="submit" variant="danger" loading={withdrawing} disabled={socialOnly && !reauthConfirmed}>
                                {withdrawing ? '처리 중' : '회원 탈퇴'}
                            </Button>
                        </div>
                    </form>
                ) : (
                    <Button variant="danger" className="mt-4" onClick={() => setWithdrawOpen(true)}>회원 탈퇴</Button>
                )}
            </Card>

            {logoutAllOpen && (
                <LogoutEverywhereDialog
                    onCancel={() => setLogoutAllOpen(false)}
                    onConfirm={logoutEverywhere}
                />
            )}
            {unsavedPending && (
                <UnsavedDialog
                    title="저장하지 않은 변경 사항이 있습니다"
                    description="지금 나가면 입력한 소개나 비밀번호 변경 내용이 사라집니다."
                    onStay={stay}
                    onLeave={confirmLeave}
                />
            )}
        </div>
    )
}
