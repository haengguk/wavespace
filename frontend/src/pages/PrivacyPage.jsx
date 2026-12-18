import LegalLayout, { LegalSection } from '../components/legal/LegalLayout'
import { OPERATOR, operatorValue } from '../legal/operator'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { SITE_NAME } from '../brand'

// 처리 위탁·국외 이전 항목을 이름·값 쌍으로 보여 줌
function Processor({ name, rows }) {
    return (
        <div>
            <h3 className="font-semibold text-mb-text">{name}</h3>
            <dl className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
                {rows.map(([term, detail]) => (
                    <div key={term} className="contents">
                        <dt className="mt-2 font-semibold text-mb-text sm:mt-0">{term}</dt>
                        <dd>{detail}</dd>
                    </div>
                ))}
            </dl>
        </div>
    )
}

export default function PrivacyPage() {
    useDocumentTitle('개인정보처리방침')

    return (
        <LegalLayout title="개인정보처리방침" effectiveDate={operatorValue(OPERATOR.privacyEffectiveDate, '시행일')}>
            <LegalSection title="1. 처리하는 개인정보">
                <p>{SITE_NAME}(이하 &lsquo;서비스&rsquo;)는 회원가입과 서비스 제공에 필요한 최소한의 정보만 처리합니다.</p>
                <ul className="list-disc pl-5">
                    <li>회원가입 시(필수): 아이디, 비밀번호(암호화하여 저장하며 운영자도 원문을 알 수 없습니다), 이메일 주소(계정 찾기와 본인 확인에 사용), 이용약관과 개인정보 수집·이용에 동의한 시각</li>
                    <li>소셜 로그인을 이용하는 경우(선택): 구글·네이버·카카오 계정의 고유 식별자와 이메일 주소. 자세한 항목은 7항에 적었습니다.</li>
                    <li>이메일 인증과 비밀번호 재설정을 위해 만드는 정보: 일회용 링크 값. 원문은 보관하지 않고 해시만 저장하며, 인증 링크는 24시간, 재설정 링크는 30분 뒤 만료됩니다.</li>
                    <li>이용 중 직접 입력하는 정보: 소개글, 프로필 사진, 선호 장르, 작성한 리뷰·게시글·댓글·리스트(배너 이미지 포함), 좋아요, 들은 기록, 나중에 듣기, 디깅에서 담은 곡 및 디깅 판단 기록, 신고 내용</li>
                    <li>서비스 이용 날짜(로그인 회원, 하루 단위): 로그인한 상태로 서비스를 이용한 날짜를 하루에 한 번만 기록합니다. 시각·접속 기기·IP 주소는 함께 저장하지 않습니다.</li>
                    <li>로그인 유지를 위한 인증 정보: 접속 중에 쓰는 인증 토큰은 브라우저 메모리에만 두고, 로그인 유지용 쿠키(HttpOnly)는 최대 30일간 저장되며 로그아웃하거나 만료되면 지워집니다. 서버에는 이 쿠키 값의 해시만 보관합니다.</li>
                    <li>방문 통계(Cloudflare Web Analytics): 열어 본 화면의 주소, 이전 페이지 주소, 화면이 열리는 데 걸린 시간, 브라우저·기기 종류, 접속 국가. 쿠키를 쓰지 않으며 회원 정보와 연결하지 않습니다.</li>
                </ul>
                <p>이메일 주소는 다른 이용자에게 공개되지 않습니다.</p>
            </LegalSection>

            <LegalSection title="2. 이용 목적">
                <p>회원 식별과 로그인, 이메일 인증과 아이디·비밀번호 찾기 안내, 소셜 로그인 계정 식별, 리뷰·커뮤니티 기능 제공, 부정 이용과 권리 침해 신고 처리, 서비스 개선을 위해 사용합니다. 서비스 이용 날짜는 가입·방문·재방문 같은 서비스 이용 통계에만 사용합니다.</p>
                <p>필수 항목(아이디, 비밀번호, 이메일)은 동의하지 않으면 회원가입을 할 수 없습니다. 소셜 로그인 정보는 소셜 로그인을 이용할 때만 처리합니다.</p>
            </LegalSection>

            <LegalSection title="3. 보유 기간과 탈퇴 시 처리">
                <p>회원 정보는 탈퇴할 때까지 보유합니다. 탈퇴하면 다음과 같이 처리합니다.</p>
                <ul className="list-disc pl-5">
                    <li>이메일 주소, 소셜 계정 연결 정보, 인증·재설정 링크 정보는 삭제합니다.</li>
                    <li>좋아요, 들은 기록, 나중에 듣기, 디깅에서 담은 곡 및 디깅 판단 기록은 삭제합니다.</li>
                    <li>비밀번호는 복구할 수 없는 값으로 바뀌고 계정은 &lsquo;탈퇴한 사용자&rsquo;로 표시됩니다.</li>
                    <li>이미 작성한 리뷰·게시글·댓글은 곡 평점 통계의 정합성을 위해 남으며 작성자는 &lsquo;탈퇴한 사용자&rsquo;로 보입니다.</li>
                </ul>
                <p>만료된 인증·재설정 링크 정보는 만료 하루 뒤에 지웁니다.</p>
                <p>서비스 이용 날짜는 기록한 날부터 13개월 동안 보관한 뒤 지웁니다. 탈퇴한 회원의 이용 날짜는 탈퇴 때 지우지 않고, 아이디가 &lsquo;탈퇴한 사용자&rsquo;를 뜻하는 내부 번호로 바뀌고 이메일과 소셜 계정 연결이 삭제되어 특정인과 이어지지 않는 통계로 남았다가 같은 13개월이 지나면 지웁니다.</p>
                <p>{operatorValue(OPERATOR.retentionAfterWithdrawal, '탈퇴 후 법령에 따라 보존하는 항목과 기간')}</p>
            </LegalSection>

            <LegalSection title="4. 제3자 제공과 처리 위탁">
                <p>이용자의 개인정보를 이용자 동의 없이 제3자에게 제공하지 않습니다. 서비스 운영을 위해 다음 업체에 처리를 위탁하며, 세 곳 모두 개인정보를 국외의 서버에 저장하거나 국외에서 처리해 개인정보가 국외로 이전됩니다.</p>
                <Processor
                    name="서버·데이터베이스 운영 (호스팅)"
                    rows={[
                        ['위탁받는 자', operatorValue(OPERATOR.hostingProcessor, 'Oracle Cloud 계약 법인명')],
                        ['업무', '서비스 서버와 데이터베이스 운영'],
                        ['이전 항목', '1항의 개인정보 전체(서버와 데이터베이스에 저장되는 정보)'],
                        ['이전 국가', operatorValue(OPERATOR.hostingCountry, '서버가 있는 국가와 리전')],
                        ['이전 시기·방법', '서비스를 이용할 때마다 정보통신망(암호화된 HTTPS 연결)으로 전송해 저장'],
                        ['보유·이용 기간', '3항의 보유 기간과 같음(회원 탈퇴 또는 위탁 계약 종료 시까지)'],
                        ['문의처', operatorValue(OPERATOR.hostingProcessorContact, 'Oracle의 개인정보 문의처')],
                    ]}
                />
                <Processor
                    name="웹사이트 전송·이미지 저장·백업 보관"
                    rows={[
                        ['위탁받는 자', 'Cloudflare, Inc.'],
                        ['업무', '웹사이트 전송과 서버 연결 중계, 프로필 사진·리스트 배너 이미지 저장, 암호화한 데이터베이스 백업 보관, 방문 통계 집계'],
                        ['이전 항목', '서비스를 이용하며 주고받는 정보(접속 IP 주소 포함), 1항의 방문 통계, 프로필 사진과 리스트 배너 이미지, 암호화한 데이터베이스 백업'],
                        ['이전 국가', `미국(본사). 전송은 Cloudflare가 여러 나라에서 운영하는 데이터센터를 거치며, 이미지와 백업은 ${operatorValue(OPERATOR.storageLocation, '저장소 위치')}에 저장`],
                        ['이전 시기·방법', '서비스를 이용할 때마다 정보통신망(암호화된 HTTPS 연결)으로 전송, 백업은 하루 한 번 암호화해 전송'],
                        ['보유·이용 기간', '이미지는 이용자가 바꾸거나 지울 때까지(프로필 사진은 탈퇴 시 삭제), 데이터베이스 백업은 30일'],
                        ['문의처', 'privacyquestions@cloudflare.com (https://www.cloudflare.com/privacypolicy/)'],
                    ]}
                />
                <Processor
                    name="인증·찾기 메일 발송"
                    rows={[
                        ['위탁받는 자', 'Resend, Inc.'],
                        ['업무', '이메일 인증 메일과 아이디·비밀번호 찾기 메일 발송'],
                        ['이전 항목', '이메일 주소, 메일 내용(아이디, 인증·재설정 링크)'],
                        ['이전 국가', '미국'],
                        ['이전 시기·방법', '메일을 보낼 때마다 정보통신망(암호화된 HTTPS 요청)으로 전송'],
                        ['보유·이용 기간', operatorValue(OPERATOR.mailProcessorRetention, 'Resend의 발송 기록 보유 기간')],
                        ['문의처', operatorValue(OPERATOR.mailProcessorContact, 'Resend의 개인정보 문의처')],
                    ]}
                />
                <p>국외 이전을 거부할 수 있습니다. 다만 위 이전은 서버 운영과 메일 발송처럼 서비스 제공에 꼭 필요한 일이어서, 거부하면 회원가입과 서비스 이용을 할 수 없습니다.</p>
            </LegalSection>

            <LegalSection title="5. 이용자의 권리">
                <p>이용자는 언제든지 내 정보를 확인·수정하고 회원 탈퇴를 요청할 수 있습니다. 계정 설정 화면에서 이메일을 바꾸거나 직접 탈퇴할 수 있습니다.</p>
            </LegalSection>

            <LegalSection title="6. 외부 서비스에서 가져오는 정보">
                <p>곡 정보, 앨범 이미지, 미리듣기, 차트는 Apple(iTunes)에서, 아티스트 사진과 정보는 Wikimedia Commons·Wikidata, fanart.tv, MusicBrainz, ListenBrainz에서, 공연 정보와 포스터는 KOPIS(공연예술통합전산망)와 setlist.fm에서, 영상은 YouTube에서 제공받습니다.</p>
                <p>서비스가 이 업체들에 회원 정보를 보내지는 않습니다. 다만 이미지, 미리듣기, 공연 포스터, 영상은 이용자의 브라우저가 각 업체의 서버에서 직접 불러오므로, 그 과정에서 IP 주소와 브라우저 정보 같은 접속 정보가 해당 업체에 전달됩니다. 곡과 앨범을 검색할 때도 이용자의 브라우저가 Apple의 서버에 직접 물어보므로, 입력한 검색어와 접속 정보가 Apple에 전달됩니다. 이때 로그인 정보는 보내지 않습니다. 곡 상세 화면에 연결된 영상이 있거나 커뮤니티 글에 YouTube 주소가 있으면 화면을 열 때 YouTube(Google)의 미리 보기 이미지를, 재생을 누를 때 플레이어를 불러오며, 이때 YouTube의 개인정보처리방침이 적용됩니다.</p>
            </LegalSection>

            <LegalSection title="7. 소셜 로그인(구글·네이버·카카오)에서 받는 정보">
                <p>소셜 로그인을 선택하면 이용자가 해당 서비스의 동의 화면에서 허용한 항목만 받습니다. 받는 항목은 다음과 같습니다.</p>
                <ul className="list-disc pl-5">
                    <li>구글: 계정 고유 식별자, 이메일 주소와 그 이메일의 인증 여부</li>
                    <li>네이버: 계정 고유 식별자, 이메일 주소(네이버에서 제공에 동의한 경우)</li>
                    <li>카카오: 계정 고유 식별자, 이메일 주소와 그 이메일의 유효·인증 여부(카카오에서 제공에 동의한 경우)</li>
                </ul>
                <p>{operatorValue(OPERATOR.googleProfileNote, '구글 로그인에서 함께 전달되는 이름·프로필 사진의 저장 여부')}</p>
                <p>고유 식별자는 같은 계정으로 다시 로그인할 때 이용자를 알아보는 데에만 쓰고, 구글·네이버·카카오 비밀번호는 서비스가 받지 않습니다. 제공자가 인증한 것으로 알려 주지 않은 이메일은 인증 메일로 확인하기 전까지 인증되지 않은 상태로 둡니다.</p>
            </LegalSection>

            <LegalSection title="8. 개인정보 보호책임자와 문의">
                <p>운영자: {operatorValue(OPERATOR.name, '운영자(사업자)명')}</p>
                <p>개인정보 보호책임자: {operatorValue(OPERATOR.privacyOfficer, '개인정보 보호책임자')}</p>
                <p>문의 이메일: {operatorValue(OPERATOR.contactEmail, '문의 이메일')}</p>
            </LegalSection>
        </LegalLayout>
    )
}
