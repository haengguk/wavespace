/** @type {import('tailwindcss').Config} */
export default {
  // 터치 기기는 누른 뒤에도 hover가 남아 회색 줄·눌린 단추처럼 보임. hover:·group-hover:는 마우스 기기에서만 생성
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // 브라우저 기본 글자 크기를 따르도록 rem. 줄 높이는 각 요소의 leading-* 또는 상속값을 쓰도록 비워 둠
      fontSize: {
        body: "0.9375rem",
        title: "0.9375rem",
        lead: "1.0625rem",
        section: "1.25rem",
        stat: "1.375rem",
        "headline-sm": "1.5rem",
        headline: "1.75rem",
        "display-sm": "2rem",
        "display-md": "2.25rem",
        display: "2.5rem",
        "display-lg": "2.75rem",
        "display-xl": "3.625rem",
        avg: "4rem",
      },
      colors: {
        mb: {
          bg: "var(--mb-bg)",
          surface: "var(--mb-surface)",
          "surface-2": "var(--mb-surface-2)",
          "surface-3": "var(--mb-surface-3)",
          border: "var(--mb-border)",
          "input-border": "var(--mb-input-border)",
          outline: "var(--mb-outline)",
          text: "var(--mb-text)",
          "text-2": "var(--mb-text-2)",
          "text-3": "var(--mb-text-3)",
          accent: "var(--mb-accent)",
          "accent-hover": "var(--mb-accent-hover)",
          "accent-soft": "var(--mb-accent-soft)",
          "accent-text": "var(--mb-accent-text)",
          "accent-ink": "var(--mb-accent-ink)",
          star: "var(--mb-star)",
          "star-edge": "var(--mb-star-edge)",
          like: "var(--mb-like)",
          danger: "var(--mb-danger)",
          cover: "var(--mb-cover)",
          "on-cover": "var(--mb-on-cover)",
          "on-cover-2": "var(--mb-on-cover-2)",
          "on-cover-hover": "var(--mb-on-cover-hover)",
          "on-cover-line": "var(--mb-on-cover-line)",
          "head-btn": "var(--mb-head-btn)",
          "head-btn-ink": "var(--mb-head-btn-ink)",
        },
      }
    },
  },
  plugins: [],
}
