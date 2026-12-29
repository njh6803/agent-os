# 2026-12-29 로그인 모드 사이트에서도 위젯이 뜬다 (portal-login 티켓 06)

## 셀프 리뷰 (`/code-review`, 고정점 `origin/dev` `f6d18fb`, 커밋 0, 파일 13, 미추적 0)

### 명세 축

Critical·Major 없음.

- Minor: `web/apps/portal/browser/portal.css`의 6행과 133행 주석이 아직 "로그인 안내 상자"를 말한다.
- Nit(이 변경 전부터): `web/apps/portal/e2e/logout.e2e.ts` 2행 "로그인이 아직 서지 않았고"가 티켓 05 뒤로 낡았다.

### 표준 축

Critical·Major 없음. 문서화된 표준의 강한 위반도 없다. 아래는 판단 사항이다.

- Minor: `deploy/standalone/README.md` 7번 "위젯에 로그인 단추가 섭니다"에 조건이 빠졌다(로그인 주소를 손으로 다르게 적었거나 빈 칸이면, 같은 항목으로 이미 로그인했으면 다르다).
- Minor: 같은 7번 "로그인을 마치면 창이 닫히며"에는 창 사이 연결을 끊는 로그인 서버라는 반례가 있다.
- Minor: README 6번의 "함께 로그아웃도 … 서는 판부터 됩니다"는 지금 거짓이다. 티켓 08이 맡았다.
- Minor: `login.e2e.ts`의 시험 이름 "로그인하기 전에 입력창이 없고"는 `input_button` 모양에서만 참이고, "화면 없이 로그인된다"는 위젯 테스트 페이지에서만 로그아웃하는 항목에서만 참이다.
- Minor: `browser/portal.ts`의 `SiteData.assurance`, `Assurance`, `assuranceOf`를 읽는 곳이 없다.
- Minor: `sites.e2e.ts`에서 상자 크기 400×560 단언이 빠졌다.
- Minor: `login.e2e.ts`의 `loginButton(page)`와 `pressLogin`의 찾기 식이 겹치고, 로그아웃 시험이 팝업 열기를 다시 적었다.
- Nit: `portal.ts` 머리의 `tokenProvider` 문단, `sites.ts` 머리의 "사이트 여섯" 출처와 "보고서 주소는 첫 사이트와 둘 다 사이트만", `login.e2e.ts`의 "사라진 것이 아니다" 주석.

## e2e 실패 진단 (`diagnosing-bugs`)

전체 위젯 테스트 페이지 e2e에서 75개 통과, 1개 실패: "같은 항목을 쓰는 두 사이트는 한 번 로그인하면 둘 다 로그인되고 로그아웃도 함께 된다". 혼자 돌려도 같게 실패했다. 원인과 처치는 아래에 적는다.

### 원인과 재현

- 로그인 없이도 재현했다. `sites.e2e.ts`에 더한 시험 "사이트를 바꾼 뒤 위젯의 단추를 처음 누르면 그 누름이 단추에 닿는다"를 혼자 돌려 빨강을 봤다(`playwright test sites.e2e.ts -g "그 누름이 단추에 닿는다"`. 덮개가 걷히지 않았다).
- 원인은 코드를 읽어 짚었고, 고친 뒤 초록이 되는지로 확인해야 한다. 사이트를 바꾸면 `#pp-switched` 한 줄이 위젯 자리 위에 서고, `browser/portal.ts`의 `mountWidget`이 `pointerdown`에서 그 줄을 비운다. 누르는 순간 위젯이 밀려 올라가 손을 떼는 자리에 단추가 없는 것으로 본다. 그래서 이 변경 전의 익명 사이트에도 있던 결함이라고 어림한다(옛 코드로는 돌려 보지 않았다).

## 디자인 시스템 웹 편집 확인 (`/sync-design-system 확인`)

`project/README.md` 하나가 고쳐진 것으로 나왔다(디자인 토큰 0, 색인 0). 저장소 원본과의 차이는 줄바꿈이 합쳐진 것과 끝에 붙은 `Consuming this system (generated — do not edit)` 이후의 몫이다(`diff`를 손으로 봤다).

> 사용자: "먼저 들인다" (설명: "들이기를 열어 웹 편집을 코드에 들인다")

들이기를 새 세션(`feature/13-web-edit-readme-page-save`)에 넘긴다. 그 병합을 기다리는 동안 화면 코드 작업을 멈춘다. 병합 뒤 `origin/dev`를 합쳐 잇는다. 남은 화면 작업은 위 결함의 고침, 리뷰의 `portal.css` 주석 두 곳, 위젯 테스트 페이지 e2e 전체다.

## 인계 (커밋 뒤)

이 세션의 제목은 `feature/06-login-mode-sites-show-the-widget`이다. 세션 컨텍스트가 인계 문턱을 넘어 커밋 뒤에 넘긴다.

### 이 세션을 연 지시문 (원문의 주요 줄)

> 다음 작업: `.scratch/portal-login/issues/06-login-mode-sites-show-the-widget.md`, 시작 프롬프트 `/implement`, 브랜치 `feature/06-login-mode-sites-show-the-widget`, 모델 Sonnet 5.6 / high, 이번 요청 범위: PR과 병합까지

사람이 직접 친 프롬프트는 이 세션에 없었다. 사람의 답은 위 디자인 시스템 절의 선택 화면 하나다.

### 고치거나 번복한 것

- "실제 모델 시험(`-m llm_portal`)은 이 클라우드 세션에서 못 돌린다"고 알린 뒤, 티켓 05 때처럼 세션을 사용자의 PC에 붙이면 돌릴 수 있다고 덧붙였다(#834 일지).
- 첫 커밋은 `check-mutations`가 막았다. `site_switching_mutations.toml`에서 없어진 동작을 겨눈 변이 하나를 걷고 다시 커밋했다.

### 커밋 f7ac24eb 까지 한 것

티켓 06의 구현과 시험, 셀프 리뷰(Critical·Major 없음), 실패 진단. 그 커밋의 pre-commit은 통과했다(`pytest`, `web-verify`, `pyright` 등이 `Passed`). 위젯 테스트 페이지 e2e는 두 사례가 빨강이다. 위젯 관리 화면 e2e와 단독 배포 e2e는 끝까지 돌리지 않았다.

디자인 들이기 세션은 `(인계함)` 상태라, 그 일은 다음 세션이 이어 PR을 낸다고 `get_session`의 요약에 적혀 있었다.

병합은 사용자에게 먼저 묻는다.
