import localFont from "next/font/local";

// 빌드 시 외부(Google) 다운로드를 없애기 위해 self-host한 Noto Sans KR.
// latin/korean을 같은 weight로 함께 선언하면 영문·숫자는 latin, 한글은 korean 파일이 쓰인다.
export const notoSansKr = localFont({
  src: [
    { path: "./fonts/noto-sans-kr-latin-100-normal.woff2", weight: "100" },
    { path: "./fonts/noto-sans-kr-korean-100-normal.woff2", weight: "100" },
    { path: "./fonts/noto-sans-kr-latin-200-normal.woff2", weight: "200" },
    { path: "./fonts/noto-sans-kr-korean-200-normal.woff2", weight: "200" },
    { path: "./fonts/noto-sans-kr-latin-300-normal.woff2", weight: "300" },
    { path: "./fonts/noto-sans-kr-korean-300-normal.woff2", weight: "300" },
    { path: "./fonts/noto-sans-kr-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/noto-sans-kr-korean-400-normal.woff2", weight: "400" },
    { path: "./fonts/noto-sans-kr-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/noto-sans-kr-korean-500-normal.woff2", weight: "500" },
    { path: "./fonts/noto-sans-kr-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/noto-sans-kr-korean-600-normal.woff2", weight: "600" },
    { path: "./fonts/noto-sans-kr-latin-700-normal.woff2", weight: "700" },
    { path: "./fonts/noto-sans-kr-korean-700-normal.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false, // self-host 방식을 채택하며 preload 시 critical path가 무거워질 것 같아서 false로 설정
  variable: "--font-noto-sans-kr",
});
