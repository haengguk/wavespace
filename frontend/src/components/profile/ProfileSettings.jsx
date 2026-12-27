import { useState } from 'react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import useUnsavedGuard from '../../hooks/useUnsavedGuard'
import UnsavedDialog from '../content/UnsavedDialog'
import { Button, ErrorNotice, PasswordInput, SOFT_FIELD_CLASS } from '../ui'
import {
    LOGIN_ID_HINT,
    ADMIN_PASSWORD_HINT,
    PASSWORD_HINT,
    normalizeLoginId,
    validateLoginId,
    validatePassword,
} from '../../utils/credentialRules'
import { logError } from '../../utils/logError'
import { isOperator } from '../../utils/userName'
import { REAUTH_REQUIRED_MESSAGE, isReauthRequired, reauthErrorMessage } from '../../utils/reauth'
import EmailSettings from './EmailSettings'
import IdentitySettings from './IdentitySettings'
import LogoutEverywhereDialog from './LogoutEverywhereDialog'
import ProfileBanner from './ProfileBanner'
import ReauthBlock from './ReauthBlock'
import SettingsSection from './SettingsSection'

const FIELD = `h-11 ${SOFT_FIELD_CLASS}`

// 위에 라벨, 아래 입력칸. 소개·아이디·비밀번호 칸 모두 작성·편집 화면의 회색 면 입력칸
function Field({ id, label, disabled = false, className = '', children }) {
    return (
        <div className={`${disabled ? 'opacity-50' : ''} ${className}`}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-mb-text-2">{label}</label>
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
    const { user, logout, logoutToHome, logoutEverywhere } = useAuth()
    const operator = isOperator(user)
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
    // 보이는 세 칸(현재 비밀번호 또는 아이디, 새 비밀번호, 확인)이 다 차야 켜짐. 형식·일치 검사는 누른 뒤 문구로 안내
    const passwordReady = !passwordLocked
        && (!hasPassword || Boolean(currentPassword))
        && (!needsLoginId || Boolean(newLoginId))
        && Boolean(password && passwordConfirm)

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
        const validationError = validatePassword(password, { admin: operator })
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
            logoutToHome()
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
        <div>
            <SettingsSection id="settings-profile" title="프로필" description="다른 회원에게 표시되는 닉네임과 소개입니다.">
                <ProfileBanner
                    username={username}
                    loginId={loginId}
                    avatarPath={avatarPath}
                    operator={operator}
                    usernameChangeableAt={usernameChangeableAt}
                    onAvatarChanged={onAvatarChanged}
                    onUsernameChanged={onUsernameChanged}
                />

                <form onSubmit={handleSaveBio} className="mt-6">
                    <Field id="profile-bio" label="소개">
                        <textarea
                            id="profile-bio"
                            value={bio}
                            onChange={(event) => setBio(event.target.value)}
                            maxLength={200}
                            rows={3}
                            className={`${SOFT_FIELD_CLASS} resize-none py-2.5 leading-relaxed`}
                            placeholder="나를 표현하는 소개를 입력하세요."
                        />
                    </Field>
                    <ErrorNotice className="mt-2">{bioError}</ErrorNotice>
                    <div className="mt-3 flex items-center justify-end gap-4">
                        <p className="text-sm tabular-nums text-mb-text-2">{bio.length}/200</p>
                        <Button type="submit" size="sm" loading={savingBio} disabled={!bioDirty} className="px-4">{savingBio ? '저장 중' : '소개 저장'}</Button>
                    </div>
                </form>
            </SettingsSection>

            <SettingsSection
                id="settings-password"
                title={hasPassword ? '비밀번호 변경' : '비밀번호 설정'}
                description={hasPassword
                    ? '변경하면 모든 기기에서 로그아웃됩니다.'
                    : needsLoginId
                        ? '로그인에 쓸 아이디와 비밀번호를 정하면 소셜 계정 없이도 로그인할 수 있습니다. 설정하면 모든 기기에서 로그아웃됩니다.'
                        : '설정하면 아이디와 비밀번호로도 로그인할 수 있습니다. 설정하면 모든 기기에서 로그아웃됩니다.'}
            >
                <form onSubmit={handleSavePassword}>
                    <div className="space-y-4">
                        {socialOnly && (
                            <ReauthBlock
                                section="password"
                                linked={linkedProviders}
                                confirmed={reauthConfirmed}
                                error={reauthErrorFor('password')}
                                action="설정하기"
                                focusOnMount={returnedSection === 'password'}
                            />
                        )}
                        {needsLoginId && (
                            <div>
                                <Field id="profile-login-id" label="아이디" disabled={passwordLocked}>
                                    <input
                                        id="profile-login-id"
                                        type="text"
                                        disabled={passwordLocked}
                                        value={newLoginId}
                                        onChange={(event) => setNewLoginId(normalizeLoginId(event.target.value))}
                                        className={`${FIELD} disabled:cursor-not-allowed`}
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        aria-describedby="profile-login-id-hint"
                                    />
                                </Field>
                                <p id="profile-login-id-hint" className="mt-1.5 text-sm text-mb-text-2">
                                    다른 사람에게 보이지 않으며 나중에 바꿀 수 없습니다. {LOGIN_ID_HINT}
                                </p>
                            </div>
                        )}
                        {hasPassword && (
                            <Field id="profile-current-password" label="현재 비밀번호">
                                <PasswordInput
                                    id="profile-current-password"
                                    soft
                                    revealLabel="현재 비밀번호 보기"
                                    value={currentPassword}
                                    onChange={(event) => setCurrentPassword(event.target.value)}
                                    autoComplete="current-password"
                                />
                            </Field>
                        )}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
                            <div>
                                <Field id="profile-new-password" label="새 비밀번호" disabled={passwordLocked}>
                                    <PasswordInput
                                        id="profile-new-password"
                                        soft
                                        revealLabel="새 비밀번호 보기"
                                        disabled={passwordLocked}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        autoComplete="new-password"
                                        aria-describedby="profile-new-password-hint"
                                    />
                                </Field>
                                <p id="profile-new-password-hint" className="mt-1.5 text-sm text-mb-text-2">{operator ? ADMIN_PASSWORD_HINT : PASSWORD_HINT}</p>
                            </div>
                            <Field id="profile-confirm-password" label="새 비밀번호 확인" disabled={passwordLocked}>
                                <PasswordInput
                                    id="profile-confirm-password"
                                    soft
                                    revealLabel="새 비밀번호 확인 보기"
                                    disabled={passwordLocked}
                                    value={passwordConfirm}
                                    onChange={(event) => setPasswordConfirm(event.target.value)}
                                    autoComplete="new-password"
                                />
                            </Field>
                        </div>
                    </div>

                    <ErrorNotice className="mt-3">{passwordError}</ErrorNotice>

                    <div className="mt-4 flex justify-end">
                        <Button type="submit" size="sm" loading={savingPassword} disabled={!passwordReady} className="px-4">
                            {savingPassword ? '저장 중' : hasPassword ? '비밀번호 변경' : '비밀번호 설정'}
                        </Button>
                    </div>
                </form>
            </SettingsSection>

            {/* 운영자는 서버가 소셜 연결을 거절하므로, 전에 연결한 계정을 해제할 때만 표시 */}
            {(!operator || linkedProviders?.length > 0) && (
                <IdentitySettings linked={linkedProviders} hasPassword={hasPassword} onChanged={onAccountChanged} />
            )}

            {/* 관리자는 메일로 비밀번호를 다시 정할 수 없어, 이미 등록한 이메일이 있을 때만 표시 */}
            {(!operator || email) && (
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
            )}

            <SettingsSection
                id="settings-sessions"
                title="로그인 유지"
                description={`${operator ? '관리자는 하루 동안 접속하지 않으면 로그아웃됩니다.' : '이 기기는 로그인한 채로 최대 30일 유지됩니다.'} 공용 기기에서 로그인했거나 기기를 잃어버렸다면 모든 기기에서 로그아웃해 로그인 유지를 끊을 수 있습니다.`}
            >
                <Button variant="secondary" size="sm" className="px-4" onClick={() => setLogoutAllOpen(true)}>모든 기기에서 로그아웃</Button>
            </SettingsSection>

            <SettingsSection
                id="settings-withdraw"
                title="회원 탈퇴"
                danger
                description={'탈퇴하면 좋아요, 들은 기록, 나중에 듣기, 디깅에서 담은 곡과 디깅 기록이 삭제되고 같은 계정으로 다시 로그인할 수 없습니다. 작성한 리뷰, 게시글, 댓글은 \u2018탈퇴한 사용자\u2019로 표시되어 남습니다.'}
            >
                {withdrawOpen ? (
                    <form onSubmit={handleWithdraw}>
                        {hasPassword ? (
                            <Field id="withdraw-password" label="현재 비밀번호">
                                <PasswordInput
                                    id="withdraw-password"
                                    soft
                                    revealLabel="탈퇴용 비밀번호 보기"
                                    autoFocus
                                    value={withdrawPassword}
                                    onChange={(event) => setWithdrawPassword(event.target.value)}
                                    autoComplete="current-password"
                                />
                            </Field>
                        ) : (
                            <>
                                <p className="text-body font-semibold text-mb-text">탈퇴하면 되돌릴 수 없습니다.</p>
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
                            <Button variant="secondary" size="sm" className="px-4" onClick={closeWithdraw} disabled={withdrawing}>취소</Button>
                            <Button type="submit" variant="danger" size="sm" className="px-4" loading={withdrawing} disabled={socialOnly && !reauthConfirmed}>
                                {withdrawing ? '처리 중' : '회원 탈퇴'}
                            </Button>
                        </div>
                    </form>
                ) : (
                    <Button variant="danger" size="sm" className="px-4" onClick={() => setWithdrawOpen(true)}>회원 탈퇴</Button>
                )}
            </SettingsSection>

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
