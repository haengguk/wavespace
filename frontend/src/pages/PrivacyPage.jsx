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
                    <li>회원가입 시(필수): 아이디, 비밀번호(암호화하여 저장하며 운영자도 원문을 알 수 없습니다), 닉네임(다른 이용자에게 보이는 이름), 이메일 주소(계정 찾기와 본인 확인에 사용), 이용약관과 개인정보 수집·이용에 동의한 시각</li>
                    <li>소셜 로그인을 이용하는 경우(선택): 구글·네이버·카카오 계정의 고유 식별자와 이메일 주소. 이때는 아이디와 비밀번호 없이 닉네임만 정합니다. 자세한 항목은 8항에 적었습니다.</li>
                    <li>이메일 인증과 비밀번호 재설정을 위해 만드는 정보: 일회용 링크 값. 원문은 보관하지 않고 해시만 저장하며, 인증 링크는 24시간, 재설정 링크는 30분 뒤 만료됩니다.</li>
                    <li>이용 중 직접 입력하는 정보: 소개글, 프로필 사진, 선호 장르, 작성한 리뷰·게시글·댓글·리스트(배너 이미지 포함), 좋아요, 들은 기록, 나중에 듣기, 디깅에서 담은 곡 및 디깅 판단 기록, 신고 내용</li>
                    <li>닉네임을 바꾼 시각: 14일에 한 번만 바꿀 수 있는 제한을 확인하기 위해 마지막으로 바꾼 시각을 저장합니다.</li>
                    <li>서비스 이용 날짜(로그인 회원, 하루 단위): 로그인한 상태로 서비스를 이용한 날짜를 하루에 한 번만 기록합니다. 시각·접속 기기·IP 주소는 함께 저장하지 않습니다.</li>
                    <li>로그인 유지를 위한 인증 정보: 접속 중에 쓰는 인증 토큰은 브라우저 메모리에만 두고, 로그인 유지용 쿠키(HttpOnly)는 최대 30일간 저장되며 로그아웃하거나 만료되면 지워집니다. 서버에는 이 쿠키 값의 해시와 로그인한 브라우저·기기 종류를 보관하며, 만료되거나 로그아웃한 지 7일이 지나면 지웁니다.</li>
                    <li>방문 통계(Cloudflare Web Analytics): 열어 본 화면의 주소, 이전 페이지 주소, 화면이 열리는 데 걸린 시간, 브라우저·기기 종류, 접속 국가. 쿠키를 쓰지 않으며 회원 정보와 연결하지 않습니다.</li>
                </ul>
                <p>닉네임, 프로필 사진, 소개글과 작성한 리뷰·게시글·댓글·공개 리스트는 다른 이용자에게 보입니다. 로그인 아이디와 이메일 주소는 공개되지 않습니다.</p>
            </LegalSection>

            <LegalSection title="2. 이용 목적">
                <p>회원 식별과 로그인, 글쓴이 표시와 회원 검색(닉네임), 이메일 인증과 아이디·비밀번호 찾기 안내, 소셜 로그인 계정 식별, 리뷰·커뮤니티 기능 제공, 부정 이용과 권리 침해 신고 처리, 서비스 개선을 위해 사용합니다. 서비스 이용 날짜는 가입·방문·재방문 같은 이용 현황을 확인하고, 최근에 이용한 회원의 주간 디깅을 준비하는 데에만 사용합니다.</p>
                <p>필수 항목(아이디, 비밀번호, 닉네임, 이메일)은 동의하지 않으면 회원가입을 할 수 없습니다. 소셜 로그인 정보는 소셜 로그인을 이용할 때만 처리합니다.</p>
            </LegalSection>

            <LegalSection title="3. 보유 기간과 탈퇴 시 처리">
                <p>회원 정보는 탈퇴할 때까지 보유합니다. 탈퇴하면 다음과 같이 처리합니다.</p>
                <ul className="list-disc pl-5">
                    <li>아이디, 닉네임, 이메일 주소, 소개글, 프로필 사진, 선호 장르, 소셜 계정 연결 정보, 인증·재설정 링크 정보는 삭제합니다. 쓰던 닉네임은 다른 이용자가 새로 쓸 수 있습니다.</li>
                    <li>좋아요, 들은 기록, 나중에 듣기, 디깅에서 담은 곡 및 디깅 판단 기록, 팔로우, 알림, 서비스 이용 날짜는 삭제합니다.</li>
                    <li>비밀번호는 복구할 수 없는 값으로 바뀌고 계정은 &lsquo;탈퇴한 사용자&rsquo;로 표시됩니다. 로그인 유지 정보는 바로 쓸 수 없게 하고 7일이 지나면 지웁니다.</li>
                    <li>이미 작성한 리뷰·게시글·댓글·리스트는 곡 평점 통계의 정합성을 위해 남으며 작성자는 &lsquo;탈퇴한 사용자&rsquo;로 보입니다. 보이지 않게 하려면 탈퇴하기 전에 직접 삭제해 주세요.</li>
                </ul>
                <p>만료된 인증·재설정 링크 정보는 만료 하루 뒤에 지웁니다.</p>
                <p>서비스 이용 날짜는 기록한 날부터 6개월 동안 보관한 뒤 지웁니다. 그 전에 탈퇴하면 탈퇴할 때 함께 지웁니다.</p>
                <p>{operatorValue(OPERATOR.retentionAfterWithdrawal, '탈퇴 후 법령에 따라 보존하는 항목과 기간')}</p>
            </LegalSection>

            <LegalSection title="4. 파기 절차와 방법">
                <p>보유 기간이 지났거나 처리 목적을 이룬 개인정보는 지체 없이 파기합니다.</p>
                <ul className="list-disc pl-5">
                    <li>파기 절차: 회원이 탈퇴하면 3항에 적은 대로 지웁니다. 보관 기간이 정해진 정보는 매일 새벽 자동 정리 작업이 기간이 지난 것을 골라 지우며, 이 작업은 개인정보 보호책임자가 관리합니다.</li>
                    <li>파기 방법: 데이터베이스의 기록과 이미지 파일은 되살릴 수 없는 방법으로 삭제합니다. 종이에 출력한 개인정보가 생기면 분쇄하거나 소각합니다.</li>
                    <li>백업: 지운 정보도 암호화한 데이터베이스 백업에는 최대 30일 동안 남아 있다가 백업이 삭제될 때 함께 사라집니다. 백업은 장애 복구와 복원 점검에만 사용합니다.</li>
                </ul>
            </LegalSection>

            <LegalSection title="5. 제3자 제공, 처리 위탁과 국외 이전">
                <p>이용자의 개인정보를 이용자 동의 없이 제3자에게 제공하지 않습니다. 서비스 운영을 위해 다음 업체에 처리를 위탁하며, 세 곳 모두 개인정보를 국외의 서버에 저장하거나 국외에서 처리해 개인정보가 국외로 이전됩니다.</p>
                <p>국외 이전의 근거는 「개인정보 보호법」 제28조의8 제1항 제3호(회원과 맺은 서비스 이용 계약을 이행하는 데 필요한 처리 위탁·보관)입니다.</p>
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
                        ['거부의 효과', '회원 정보를 저장할 수 없어 회원가입과 로그인이 필요한 기능을 이용할 수 없음'],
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
                        ['거부의 효과', '모든 화면이 Cloudflare를 거쳐 전송되므로 서비스를 이용할 수 없음. 프로필 사진·배너 이미지와 방문 통계는 따로 거부할 수 있으며, 거부해도 나머지 기능은 그대로 이용'],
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
                        ['거부의 효과', '인증 메일과 찾기 메일을 받을 수 없음. 아이디와 비밀번호로 가입한 회원은 이메일 인증을 마칠 수 없어 서비스 이용이 제한됨'],
                    ]}
                />
                <div>
                    <h3 className="font-semibold text-mb-text">국외 이전을 거부하는 방법과 절차</h3>
                    <p className="mt-1">이용자는 개인정보의 국외 이전을 거부할 수 있습니다. 거부했을 때 이용할 수 없는 기능은 위 업체별 &lsquo;거부의 효과&rsquo;에 적었습니다.</p>
                    <ul className="mt-2 list-disc pl-5">
                        <li>가입하기 전: 회원가입을 하지 않으면 1항의 회원 정보가 이전되지 않습니다. 화면을 볼 때 생기는 접속 정보의 이전은 서비스 접속을 중단해 거부할 수 있습니다.</li>
                        <li>가입한 뒤: 계정 설정에서 탈퇴하거나 문의 이메일({operatorValue(OPERATOR.contactEmail, '문의 이메일')})로 거부할 업체와 가입한 이메일 주소를 알려 주세요. 본인인지 확인한 뒤 지체 없이 처리하고 결과를 답장으로 알려 드립니다.</li>
                        <li>프로필 사진과 리스트 배너 이미지: 올리지 않거나, 올린 이미지를 지우면 됩니다.</li>
                        <li>방문 통계: 브라우저의 콘텐츠 차단 기능으로 static.cloudflareinsights.com을 막으면 수집되지 않습니다.</li>
                    </ul>
                </div>
            </LegalSection>

            <LegalSection title="6. 이용자의 권리">
                <p>이용자는 언제든지 내 정보를 확인·수정하고 회원 탈퇴를 요청할 수 있습니다. 계정 설정 화면에서 이메일을 바꾸거나 직접 탈퇴할 수 있습니다.</p>
            </LegalSection>

            <LegalSection title="7. 외부 서비스에서 가져오는 정보">
                <p>곡 정보, 앨범 이미지, 미리듣기, 차트는 Apple(iTunes)에서, 아티스트 사진과 정보는 Wikimedia Commons·Wikidata, fanart.tv, MusicBrainz, ListenBrainz에서, 공연 정보와 포스터는 KOPIS(공연예술통합전산망)와 setlist.fm에서, 영상은 YouTube에서 제공받습니다.</p>
                <p>서비스가 이 업체들에 회원 정보를 보내지는 않습니다. 다만 이미지, 미리듣기, 공연 포스터, 영상은 이용자의 브라우저가 각 업체의 서버에서 직접 불러오므로, 그 과정에서 IP 주소와 브라우저 정보 같은 접속 정보가 해당 업체에 전달됩니다. 곡과 앨범을 검색할 때도 이용자의 브라우저가 Apple의 서버에 직접 물어보므로, 입력한 검색어와 접속 정보가 Apple에 전달됩니다. 이때 로그인 정보는 보내지 않습니다. 곡 상세 화면에 연결된 영상이 있거나 커뮤니티 글에 YouTube 주소가 있으면 화면을 열 때 YouTube(Google)의 미리 보기 이미지를, 재생을 누를 때 플레이어를 불러오며, 이때 YouTube의 개인정보처리방침이 적용됩니다.</p>
            </LegalSection>

            <LegalSection title="8. 소셜 로그인(구글·네이버·카카오)에서 받는 정보">
                <p>소셜 로그인을 선택하면 이용자가 해당 서비스의 동의 화면에서 허용한 항목만 받습니다. 받는 항목은 다음과 같습니다.</p>
                <ul className="list-disc pl-5">
                    <li>구글: 계정 고유 식별자, 이메일 주소와 그 이메일의 인증 여부</li>
                    <li>네이버: 계정 고유 식별자, 이메일 주소(네이버에서 제공에 동의한 경우)</li>
                    <li>카카오: 계정 고유 식별자, 이메일 주소와 그 이메일의 유효·인증 여부(카카오에서 제공에 동의한 경우)</li>
                </ul>
                <p>{operatorValue(OPERATOR.googleProfileNote, '구글 로그인에서 함께 전달되는 이름·프로필 사진의 저장 여부')}</p>
                <p>고유 식별자는 같은 계정으로 다시 로그인할 때 이용자를 알아보는 데에만 쓰고, 구글·네이버·카카오 비밀번호는 서비스가 받지 않습니다. 제공자가 인증한 것으로 알려 주지 않은 이메일은 인증 메일로 확인하기 전까지 인증되지 않은 상태로 둡니다.</p>
            </LegalSection>

            <LegalSection title="9. 개인정보 보호책임자와 문의">
                <p>운영자: {operatorValue(OPERATOR.name, '운영자(사업자)명')}</p>
                <p>개인정보 보호책임자: {operatorValue(OPERATOR.privacyOfficer, '개인정보 보호책임자')}</p>
                <p>문의 이메일: {operatorValue(OPERATOR.contactEmail, '문의 이메일')}</p>
            </LegalSection>
        </LegalLayout>
    )
}
