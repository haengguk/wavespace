// 약관·개인정보처리방침에 들어가는 운영자 정보. 비어 있으면 화면에 "[입력 필요]"로 표시
export const OPERATOR = {
    name: '송형욱',
    contactEmail: 'guddnrb14@naver.com',
    privacyOfficer: '송형욱 (연락처 010-7334-6899)',
    rightsContactEmail: 'guddnrb14@naver.com',
    effectiveDate: '2026년 12월 9일',
    retentionAfterWithdrawal: '탈퇴 후 법령에 따라 별도로 보존하는 개인정보는 없습니다.',
    hostingNote: '서비스 서버와 데이터베이스는 Oracle Cloud Infrastructure의 일본 도쿄 리전에서 운영되어, 이용자의 정보는 일본에 있는 서버에 저장됩니다.',
    mailProcessorContact: 'privacy@resend.com (https://resend.com/legal/privacy-policy)',
    mailProcessorRetention: '발송 메일과 발송 로그는 발송일로부터 30일간 보관 후 삭제(Resend 정책 기준)',
    googleProfileNote: '구글 로그인 시 함께 전달되는 이름과 프로필 사진은 저장하지 않으며, 계정 고유 식별자(sub)와 이메일 주소만 사용합니다.',
}

export const PLACEHOLDER = '[입력 필요]'

export const operatorValue = (value, label) => (value ? value : `${PLACEHOLDER} ${label}`)
