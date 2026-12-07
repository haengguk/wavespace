package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;

// Git에 없는 로컬 설정 파일에 기대지 않도록 CI와 같은 PostgreSQL 테스트 구성 사용
@PostgreSqlIntegrationTest
class WavespaceApplicationTests {

	@Test
	void contextLoads() {
	}

}
