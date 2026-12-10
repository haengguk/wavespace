# Wavespace 브랜드 자산

배경 제거 잔여 픽셀을 지우고 여백을 정리한 원본 PNG(투명 배경)입니다. 사이트에 직접 배포되지 않으며, 새 크기나 형식이 필요할 때 여기서 만듭니다.

| 파일 | 용도 |
|---|---|
| `wavespace-logo-color.png` | 기본 로고. 밝은 배경 (사이트 내비게이션·로그인·푸터) |
| `wavespace-logo-color-on-dark.png` | 어두운 배경용 컬러 로고 |
| `wavespace-logo-black.png` | 단색 검정. 인쇄·흑백 매체 |
| `wavespace-logo-white.png` | 단색 흰색. 사진이나 진한 색 위 |
| `wavespace-mark-color.png` | 심볼만. 정사각형이 아닌 자리의 아이콘 |
| `wavespace-app-icon.png` | 앱 아이콘 (파란 사각형 + 흰 심볼) |

브랜드 파랑: `#0001FB`

## 사이트에 쓰는 파생 파일

- `frontend/src/assets/brand/wavespace-wordmark-{36,72,108}.webp`: 기본 로고에서 워드마크 부분(심볼 오른쪽, x=166부터)만 잘라 높이 36·72·108px로 줄인 무손실 WebP. 글자색은 단색, 가장자리 알파 보존. `BrandLogo` 컴포넌트가 표시 크기·화면 배율에 맞는 한 장을 고름
- `frontend/public/favicon.svg`, `favicon.ico`(16·32·48), `apple-touch-icon.png`(180, 모서리 없음): 앱 아이콘의 막대 위치를 측정해 다시 그린 것. 작은 크기에서도 선명함
