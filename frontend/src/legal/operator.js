import { CONTACT_EMAIL, RIGHTS_CONTACT_EMAIL } from './contact'

// 약관·개인정보처리방침에 들어가는 운영자 정보. 비어 있으면 화면에 "[입력 필요]"로 표시
export const OPERATOR = {
    name: '송형욱',
    contactEmail: CONTACT_EMAIL,
    privacyOfficer: '송형욱 (연락처 010-7334-6899)',
    rightsContactEmail: RIGHTS_CONTACT_EMAIL,
    // 두 문서를 고치는 때가 달라 시행일도 따로
    termsEffectiveDate: '2026년 12월 30일',
    privacyEffectiveDate: '2026년 12월 30일',
    retentionAfterWithdrawal: '탈퇴 후 법령에 따라 별도로 보존하는 개인정보는 없습니다.',
    // Oracle Cloud 계정의 계약 법인명과 그 개인정보 문의처
    hostingProcessor: '한국오라클 유한회사 (Oracle Korea Ltd.)',
    hostingProcessorContact: '개인정보 문의 양식 (https://www.oracle.com/kr/legal/data-privacy-inquiry-form/)',
    hostingCountry: '일본 (Oracle Cloud Infrastructure 도쿄 리전)',
    // R2 버킷(wavespace-media, wavespace-db-backups) 설정 화면의 위치 값
    storageLocation: '아시아·태평양 지역(Cloudflare R2 위치 APAC)',
    mailProcessorContact: 'privacy@resend.com (https://resend.com/legal/privacy-policy)',
    mailProcessorRetention: '발송 메일과 발송 로그는 발송일로부터 30일간 보관 후 삭제(Resend 정책 기준)',
    googleProfileNote: '구글 로그인 시 함께 전달되는 이름과 프로필 사진은 저장하지 않으며, 계정 고유 식별자(sub)와 이메일 주소만 사용합니다.',
}

export { PLACEHOLDER, operatorValue } from './contact'
