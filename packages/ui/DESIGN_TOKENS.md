# 디자인 토큰 — 구노 디자인 시스템 이식

정본: 구노 디자인 시스템(goono-design-system@1.0.0)의 JS 토큰 `gds_service`·`gds_system`·`gds_theme`·`gds_typo`.
값은 `src/styles/globals.css` 의 `@theme` 에 그대로 옮겼다. Tailwind 기본 팔레트·글자 크기·그림자·radius·breakpoint 는 지웠으므로
아래 이름만 쓴다(임의 값 `text-[13px]`·`#hex` 도 쓰지 않는다).

| 구노                                                                                                  | Tailwind 클래스                                                                                             |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `gds_service.primary_50~1000`, `green_*`, `cool_gray_*`, `gray_*`                                     | `bg-primary-600`, `text-green-700`, `border-cool-gray-200`, `bg-gray-100` …                                 |
| `gds_system.danger_*`, `warning_*`, `success_*`                                                       | `bg-danger-50`, `text-warning-600`, `bg-success-500` …                                                      |
| `gds_theme.primary` / `service_green` / `danger` / `success` / `warning`                              | `primary` / `secondary` / `danger`(=`destructive`) / `success` / `warning`                                  |
| textcolor `title` / `text` / `cool_text` / `disabled` / `primary_light`                               | `text-title` / `text-body` / `text-cool-body` / `text-disabled` / `text-primary-light`                      |
| `gds_typo.h1~h5`                                                                                      | `text-h1` … `text-h5`                                                                                       |
| `gds_typo.b1_r` … `b4_b`, `ele1_m` … `ele3_b`, `caption1_r` … `caption2_b`                            | `text-b1-r` … `text-b4-b`, `text-ele1-m` … `text-ele3-b`, `text-caption1-r` … `text-caption2-b`             |
| `shadow_1` · `shadow_2` · `shadow_3` · `shadow_4` · `shadow_5`                                        | `shadow-xs` · `shadow-sm` · `shadow-md` · `shadow-lg` · `shadow-xl`                                         |
| `round_1` · `round_2` · `round_3` · `round_4` · `round_5` · `round_6`                                 | `rounded-xs` · `rounded-sm` · `rounded-md` · `rounded-lg` · `rounded-xl` · `rounded-2xl`                    |
| `border_3`                                                                                            | `border border-border`                                                                                      |
| `break_xs` · `sm` · `tablet` · `md` · `lg` · `xl`                                                     | `xs:` · `sm:` · `tablet:` · `md:` · `lg:` · `xl:` (min-width)                                               |
| `max_content` · `max_content_lg` · `max_content_md` · `max_section_lg` · `max_wrap` · `sidebar_width` | `max-w-content` · `max-w-content-lg` · `max-w-content-md` · `max-w-section-lg` · `max-w-wrap` · `w-sidebar` |
| `base_container`                                                                                      | `page-gutter` (apps/web)                                                                                    |
| `dim_bg`                                                                                              | `bg-dim`                                                                                                    |

## 원본과 다르게 옮긴 것

- **굵기**: 구노는 `font_regular: 500` 이 Regular 파일, `font_medium: 600` 이 Medium 파일을 쓰도록 숫자를 한 칸씩 올려 매핑했다.
  여기는 표준 Noto Sans KR 파일을 쓰므로 같은 모양이 나오게 regular 400 · medium 500 · bold 700 · light 300 으로 맞췄다.
- **그림자·radius 이름**: 구노의 1~6 번호 대신 Tailwind 크기 이름에 값을 넣었다(shadcn 계열 컴포넌트를 그대로 쓰기 위해). 값은 원본 그대로.
- **포커스 링**: 구노 원본에 값이 없어 `primary-500` 으로 정했다.

## 옮기지 않은 것

- 다크 모드 — 구노에 없음.
- 모바일 제목 크기(`h1_mobile` 등) — 적용할 breakpoint 가 원본에 없음.
- 버튼 높이·패딩(`btn_height_*` 등)과 50개 컴포넌트(MUI v4 기반) — 컴포넌트를 만들 때 필요한 것만 옮긴다.
- `body { user-select: none }` — 고객 정보 복사가 필요한 업무 화면이라 제외.

## 대비 주의

- `secondary`(green-700 `#1cb56c`) 위 흰 글자는 대비 약 2.6:1 로 본문 기준(4.5:1)에 못 미친다. 원본 값이라 그대로 두고, 작은 글자에는 쓰지 않는다.
- `warning`(`#ffb300`) 위에는 흰 글자 대신 `text-title` 을 쓴다.

## 버튼 크기

화면마다 크기가 섞이지 않게 두 가지만 쓴다.

| 쓰는 곳                                            | 높이 | 지정                                                                        |
| -------------------------------------------------- | ---- | --------------------------------------------------------------------------- |
| 줄 안·헤더의 동작(수정·삭제·고정·로그아웃·알림 벨) | 32px | `Button size="md"`, `DeleteButton`(32px 고정), `NotificationBell size={32}` |
| 입력창 옆·폼의 주요 버튼(저장·추가·가져오기)       | 40px | `Button size="lg"` — `Input` 기본 높이(40px)와 같다                         |

`size="sm"`(28px)·`xl`(48px)은 따로 이유가 있을 때만 쓴다. 목록의 한 줄에서는 이름을 `truncate` 로 줄이고 동작 버튼 묶음은 `shrink-0` 으로 오른쪽 같은 자리에 둔다.

## 컴포넌트

| 컴포넌트                | 출처                                                      | 비고                                                                                                 |
| ----------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `Button`                | 구노 SolidButton 규격(색·높이 48/40/32/28·round_3)        | variant: primary·primaryLine·white·gray·grayLine·coolGray·coolGrayLine·green·danger·navy             |
| `Input`                 | 구노 GoonoTextField 규격(높이 40/48/56·round_4·포커스 링) | Rare UI 에 입력창 없음                                                                               |
| `toast` / `Toaster`     | Rare UI Toast                                             | `src/components/rare/`                                                                               |
| `DeleteButton`          | Rare UI Delete Button                                     | 그 자리 확인(다이얼로그 없음). `label` 로 낭독 이름 지정                                             |
| `BounceSidebar`         | Rare UI Bounce Sidebar                                    | 세로 메뉴 + 튀어 이동하는 점. `items` 에 `href` 를 주면 링크. 점 색 `dotColor`(기본 primary)         |
| `GooeyNav`              | Rare UI Gooey Nav                                         | 가로 탭 내비. `href` 가 현재 경로와 같으면 자동 선택. 크기 xs·sm·md·lg                               |
| `NotificationBell`      | Rare UI Notification Bell                                 | `count` 가 늘면 종이 흔들림. 배지 색 red·orange·green·blue. `label` 로 낭독 이름 지정                |
| `TaskList` / `TaskItem` | Rare UI Task List                                         | 체크하면 줄 긋고 아래로 내려감. 강조색 `accent`(기본 primary)                                        |
| `AnimatedCounter`       | Rare UI Animated Counter                                  | 숫자 휠. 색·글자 크기는 부모(`className`)에서 받는다                                                 |
| `FamilyDrawer`          | Rare UI Family Drawer                                     | 아래 서랍, 화면(`view`) 전환 시 높이 변형. 원본 지갑 데모 내용은 빼고 껍데기만. `title` 필수(낭독용) |
| `RailToc`               | Rare UI Rail TOC                                          | 스크롤 따라 비행기가 움직이는 목차. `items[].id` 가 본문 제목의 id 와 같아야 한다                    |
| `StepPlayer`            | Rare UI Step Player                                       | 단계 진행 막대 + 재생·일시정지. `duration` 은 ms                                                     |
| `PasswordInput`         | Rare UI Password Input                                    | 눈 버튼으로 보기/숨기기. `onChange` 는 문자열. 높이 40px, 강도 표시 `strength` 는 기본 끔            |

**Rare UI 를 가져올 때** — `src/components/rare/` 에 두고: 파일 머리에 저작권 고지 유지(라이선스 조건),
고정색(`#hex`)을 위 토큰으로, `dark:` 변형 삭제(앱에 다크 모드 없음 — 남기면 OS 다크 모드에서 그 컴포넌트만 어두워짐),
영어 접근성 라벨을 한국어로. 라이선스 전문: `src/components/rare/LICENSE`. 앱 출처 표시: 설계사 앱 `/settings/about`.
