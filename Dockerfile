# syntax=docker/dockerfile:1

# jar 출처. build: 이미지 안에서 Gradle 빌드(로컬 기본), prebuilt: CI 테스트 작업이 넘긴 build/docker/app.jar.
# prebuilt는 테스트를 통과한 jar를 그대로 쓰고 arm64 러너의 Maven Central 재다운로드(429 위험) 방지.
ARG JAR_SOURCE=build

# jar는 CPU 구조와 무관하므로 빌드 머신 구조에서 컴파일. ARM64 교차 빌드 시 Gradle의 QEMU 실행 방지.
FROM --platform=$BUILDPLATFORM eclipse-temurin:17-jdk-jammy@sha256:8fa8154a51eb54bcc7d2579576ed1003beeb81e1efd6b9b2e2bee92d3e42ece3 AS jar-build
WORKDIR /app
COPY gradlew .
COPY gradle gradle
COPY build.gradle settings.gradle ./
COPY src src
# Windows에서 체크아웃한 gradlew의 CRLF 제거
RUN sed -i 's/\r$//' gradlew && chmod +x gradlew
# 테스트는 CI에서 별도 실행
RUN ./gradlew bootJar -x test --no-daemon \
    && cp "$(ls build/libs/*.jar | grep -v -- '-plain.jar$')" /app/app.jar

FROM scratch AS jar-prebuilt
COPY build/docker/app.jar /app/app.jar

# 선택하지 않은 단계는 BuildKit이 실행하지 않음
FROM jar-${JAR_SOURCE} AS jar

FROM eclipse-temurin:17-jre-jammy@sha256:fd8fcfc0a08450cb9989b780d5c2d4e62d10d94bb7a0624e41d5431dc09fbaf9
# 컨테이너 탈취 시 피해 범위를 줄이기 위한 비루트 실행
RUN groupadd --system --gid 10001 wavespace \
    && useradd --system --uid 10001 --gid wavespace --no-create-home --shell /usr/sbin/nologin wavespace
WORKDIR /app
COPY --from=jar --chown=wavespace:wavespace /app/app.jar /app/app.jar
USER 10001:10001
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080
# /actuator/info에 표시할 커밋. 커밋마다 바뀌는 값이라 앞 단계의 캐시가 깨지지 않도록 마지막에 배치.
ARG REVISION=unknown
ENV APP_REVISION=$REVISION
# exec 형식으로 종료 신호를 Java에 직접 전달
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
