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

## 이어받은 세션 (커밋 뒤 인계, 2026-12-29)

사람이 직접 친 프롬프트는 이 세션에도 없었다. 첫 메시지는 앞 세션이 보낸 지시문이다. 이 세션의 제목은 `feature/06-login-mode-sites-show-the-widget`이다.

### 한 것

- `origin/dev`를 두 번 합쳤다(`a11a4c6`, `ca111ff`). 충돌은 없었다. 둘째 합치기 뒤 `uv run python tools/run_checks.py`와 ruff 둘이 통과했다(실행).
- 위젯 관리 화면 e2e: 13개 통과(실행, 첫 합치기 뒤의 판).
- 단독 배포 e2e: 42개 통과(실행, `ca111ff`). 처음에는 이미지 짓기가 `invalid peer certificate: UnknownIssuer`로 멈췄다. 스크래치패드의 스크립트로 프록시 인증서를 더한 python·node 밑바탕 이미지를 지어 여섯 이미지를 만든 뒤 `AGENT_OS_STANDALONE_NAMESPACE`와 `AGENT_OS_STANDALONE_VERSION`을 주어 돌렸다. 저장소 파일은 고치지 않았다. 대기열 `standalone-e2e-cloud-build-needs-proxy-ca`에 적힌 일이 한 번 더 났다(회고에서 셀 것).
- 구현 전부터 초록이던 시험 "익명으로 고지를 확인한 브라우저는..."을 변이로 봤다(`.scratch/portal-login/probes/anonymous_ack_mutations.toml`, 커밋 `9ddcbf3`). 빨강이다. 처음 손으로 넣은 변이(`anonymousIdOf({})`)는 로그인한 이름이 서지 않아 빨갰다(실패 출력을 봤다). `{}`에 `find`가 없어 서버가 예외를 낸 것으로 본다(코드를 읽었다). 그래서 `anonymousIdOf([])`로 바꿨다.

### 남은 것

화면 코드는 고치지 않았다. PR #836이 아직 열려 있다. #836이 바꾸는 파일은 `.scratch/`와 `docs/journal/`의 문서뿐이다(`gh api .../pulls/836/files`로 봤다). 사용자에게 병합을 기다릴지 지금 고칠지 물었고 답은 아직 없다.

1. 빨간 e2e 둘의 고침. 원인 어림은 위 "원인과 재현" 절이다. `mountWidget`의 `pointerdown`을 `click`으로 바꾸는 안을 먼저 본다(아직 돌려 보지 않았다). `site_switching_mutations.toml`의 3번·4번 변이를 함께 본다.
2. `portal.css` 주석 두 곳과 `e2e/logout.e2e.ts` 2행.
3. 위젯 테스트 페이지 e2e 전체. 화면 코드를 고친 뒤 위젯 관리 화면 e2e를 다시 돌린다. 단독 배포 e2e의 다시 돌림은 `deploy/`나 `e2e-stack`이 바뀔 때만이다.
4. 티켓 체크박스와 `Status: done`, `plan_table.py`, PR 직전 리뷰, PR, 봇 리뷰, 병합(사용자에게 먼저 묻는다).
5. `-m llm_portal`은 이 클라우드에서 못 돌린다. 병합 전에 방법(티켓 05처럼 사용자의 PC)을 사용자에게 묻는다.

## 화면 코드 고침과 마무리 (2026-12-30)

### 받은 말

바로 앞 세션이 알렸다: PR #836이 `dev`에 병합됐다(`gh api`로도 확인했다, `619cc754`). 그 글은 티켓 06 PR의 병합 승인이 아니라고 적었다.

그 뒤 다른 세션("커밋 실패 중재 처리")이 계정 전환을 위한 마무리를 전했다. 그 세션이 옮긴 사용자의 말이고, 이 세션에 사람이 직접 친 것은 아니다.

> 사용자(전해 들음): "새로운 계정으로 작업 이어나갈 수 있게 클라우드 세션들 마무리 해줘. 더 이상 새로운 작업 이어서 하지 못하게 막고 지금 작업 중인 것들은 끝까지 마무리하지 말고 이어받을 수 있을 정도가 되면 마무리 해줘."

전한 지시: 새 작업·인계·새 PR·리뷰 회차·병합을 하지 않고, 남은 변경을 커밋해 푸시하고, 이어받을 내용을 일지에 적는다.

### 한 것

- `origin/dev`(`619cc754`까지)를 합쳤다.
- `/sync-design-system 확인`: 판정 `clean`, 결정 `continue`(실행).
- 합친 판에서 위젯 테스트 페이지 e2e가 75개 통과, 앞의 2개가 같게 실패했다(실행).
- 고침: `browser/portal.ts`의 `mountWidget`이 정보 글을 `pointerdown` 대신 `click`에서 거둔다. `keydown`은 그대로다. 고친 뒤 위젯 테스트 페이지 e2e 77개가 모두 통과했다(실행). 원인 어림(누르는 순간 위젯이 밀려 올라간다)은 이 결과와 맞는다.
- 리뷰의 낡은 주석 셋(`portal.css` 두 곳, `e2e/logout.e2e.ts` 머리)을 고쳤다.

### 남은 것 (다음 세션)

1. 위 고침의 셀프 리뷰(`/code-review`). 마무리 지시 때문에 하지 않았다.
2. 위젯 관리 화면 e2e를 다시 돌린다. 13개 통과는 화면 고침 전의 판이다. 단독 배포 e2e(42개 통과, `ca111ff`)는 그 뒤 `deploy/`와 `e2e-stack`이 이 브랜치에서 바뀌지 않았다. 새로 합친 `dev`가 `deploy/standalone/evaluation-sets/`를 바꿨으므로 다시 돌릴지 정한다.
3. 티켓 체크박스와 `Status: done`, `uv run python tools/plan_table.py`.
4. PR 직전 리뷰(`/security-review`, `bug-perf-review`), PR(base `dev`), 봇 리뷰.
5. 티켓은 `-m llm_portal` 초록을 요구한다. 클라우드에서는 못 돌린다. 병합 전에 방법(티켓 05처럼 사용자의 PC)을 사용자에게 묻는다.
6. 병합은 사용자에게 먼저 묻는다.

클라우드에서 단독 배포 e2e를 돌릴 때는 프록시 인증서를 더한 python·node 밑바탕 이미지가 필요하다(위 "이어받은 세션" 절).

### 다음 세션에 넣을 시작 프롬프트

```
/implement .scratch/portal-login/issues/06-login-mode-sites-show-the-widget.md
브랜치 feature/06-login-mode-sites-show-the-widget 를 이어받는다. 파일을 읽거나 고치기 전에 git fetch origin feature/06-login-mode-sites-show-the-widget, git switch feature/06-login-mode-sites-show-the-widget, git merge --ff-only origin/feature/06-login-mode-sites-show-the-widget 를 차례로 친다. 먼저 docs/journal/2026-12-29-2131-login-mode-sites-show-the-widget.md 의 "남은 것 (다음 세션)" 절을 읽고 거기부터 잇는다. PR과 병합까지이고 병합은 사용자에게 먼저 묻는다.
```

## 마지막 고침의 셀프 리뷰 (2026-12-30, 이어받은 세션)

### 받은 말

사람이 직접 친 프롬프트는 이 세션에 없었다. 첫 메시지는 앞 세션이 보낸 지시문이고(시작 프롬프트 `/implement`, 이번 요청 범위 "PR과 병합까지. 병합은 사용자에게 먼저 묻는다"), 그 글은 마지막 고침의 셀프 리뷰부터 하라고 했다.

### 범위와 결과

`git diff 4aec7d1 1f6870b` (파일 4, 커밋 1, 미추적 0). 명세 축과 표준 축 모두 Critical·Major 없음.

- 고침: `portal.css` 머리의 칠하는 것 목록이 닫힌 목록이라 들르는 페이지가 빠졌다. 일반 문장으로 바꿨다. 새 문장은 "이 파일은 위젯 테스트 페이지 서버가 내는 페이지들을 칠한다."와 "로그인과 로그아웃의 새 창에 서는 페이지도 들어오는 문의 틀과 알림을 쓴다."다.
- 고침: `portal.ts`의 "그 누름이 사라진다"를 "그 누름이 사라질 수 있다"로 좁혔다(단추의 위쪽 끝을 누르면 떼는 자리에도 단추가 남을 수 있다). "누를 때"는 "클릭하거나 키를 누를 때"로, 독스트링의 "눌렀거나"는 "클릭했거나"로 바꿨다.
- 고침: 티켓 06에 `click`으로 바꾼 일을 적었다. `pilot-portal` 명세의 `pointerdown`은 끝난 기능의 기록이라 두었다.
- 남김: 오른쪽·가운데 클릭, 비활성 단추, 터치 스크롤은 이제 정보 글을 거두지 않는다(명세 축이 Chromium 탐침으로 본 것과 표준에서 읽은 것). 글이 다음 클릭이나 키 입력까지 남을 뿐이라 두었다.
- 남김: `.pp-login` 클래스 이름은 티켓이 남기라고 정했다.

### 돌린 것

- `origin/dev`(`f91542e`까지)를 합쳤다. 충돌은 없었고 `tools/sibling_overlap.py`가 겹침 없음이라고 했다.
- 위젯 관리 화면 e2e: 13개 통과(실행, `dev`를 합친 판. 위 주석 고침 전).
- 단독 배포 e2e는 다시 돌리지 않았다. 통과한 `ca111ff` 뒤로 `deploy/`에서 바뀐 것은 `dev`가 들여온 `evaluation-sets/`뿐이고 `e2e-stack`은 바뀌지 않았다(`git diff --stat`, 손으로 봤다).
- 주석 고침 뒤 `pnpm -C web lint`, `format`, `typecheck`, 위젯 테스트 페이지의 Vitest 562개 통과(실행).
- `/sync-design-system 확인`: 판정 `clean`, 결정 `continue`(실행). 이 계정에서는 디자인 시스템 아티팩트가 다른 조직의 것이라 `read_file`이 거부해 `read_shared_artifact`로 읽었고, 그 출력은 파일이 아니라 글로 와서 이 세션의 기록 파일에서 스크립트로 꺼냈다. 18개 파일의 크기가 도구가 알려 준 값과 같았다(손으로 봤다).

## PR 직전 리뷰 (2026-12-30)

CodeRabbit CLI는 이 환경에 없어(`which coderabbit`, 손으로 봤다) 내장 `/security-review`와 `bug-perf-review` 서브에이전트를 돌렸다. `/security-review`가 보는 `origin/HEAD`가 이 클론에 없어 `git remote set-head origin dev`를 쳤다.

### 보안 (`/security-review`)

지적 0건. 조사 서브에이전트가 코드를 읽어 본 것이고 실행은 하지 않았다. 로그인 사이트가 새로 부르는 끝점 앞에 운영자 인증과 요청 출처 검사가 있고, `login` 사이트의 토큰 끝점은 익명 토큰을 내지 않으며, 페이지 스크립트에 새 HTML 주입 자리와 로그가 없다고 보고했다. 지적이 없어 거짓 양성 거르기 단계는 돌릴 대상이 없었다.

### 버그·성능 (`bug-perf-review`)

지적 0건(유효 0, 보류 0, 오탐 0). 코드를 읽어 판정했고 시험과 함수는 돌리지 않았다고 보고했다.

## 티켓 마감 (2026-12-30)

티켓 06을 `done`으로 바꿨다. 검증 칸은 비워 두었다. `-m llm_portal`을 이 클라우드 세션에서 돌리지 못했고(`env`에 `ANTHROPIC_API_KEY`가 없다, 손으로 봤다), 병합 전에 방법을 사용자에게 묻는다.

앞 절의 "단추의 위쪽 끝을 누르면 떼는 자리에도 단추가 남을 수 있다"는 CSS 값으로 낸 어림이고 실행해 보지 않았다.

## PR을 연 뒤 인계 (2026-12-30)

이 세션의 제목은 `feature/06-login-mode-sites-show-the-widget`이었다. 사람이 직접 친 프롬프트는 이 세션 끝까지 없었다. 세션 컨텍스트가 인계 문턱을 넘은 채 `PR 연 뒤` 경계에 와서 넘긴다.

PR #844(base `dev`, 헤드 `d79d54a`에서 열었다). `@coderabbitai review` 코멘트는 아직 남기지 않았다.

사용자에게 아직 묻지 않은 것이 둘이다.

1. `-m llm_portal`을 어떻게 돌릴지. 후보는 셋이다: 사용자의 PC에 세션을 붙여 돌린다(티켓 05의 길), 이 환경에 Anthropic API 키를 네트워크 비밀로 저장해 클라우드에서 돌린다(되는지는 해 보지 않았다), 돌리지 않고 병합한다(티켓의 검증 칸이 빈 채 남는다). 고르는 것은 사용자다.
2. 병합해도 되는지. 병합은 사용자에게 먼저 묻는다.

회고 때 셀 것: 이 계정에서 디자인 시스템 아티팩트가 다른 조직의 것으로 잡혀 `read_file`이 거부됐고, `read_shared_artifact`의 글 출력을 세션 기록 파일에서 꺼내 확인을 마쳤다. 대기열 `sync-skill-lacks-cloud-artifact-tools`가 적은 것(도구 이름)과는 다른 모양이다.

## 넘긴 뒤 받은 병합 지시 (2026-12-30)

새 세션을 연 뒤, 넘긴 세션에 사용자가 직접 말했다.

> 사용자: "병합도 진행해"

새 세션은 `-m llm_portal`을 PC에서 돌릴지 묻고 멈춰 있었고(`get_session`의 요약을 봤다), 넘긴 세션이 전하는 말은 새 세션에게 사용자의 승인이 아니다. 그래서 넘긴 세션이 병합을 맡고, 새 세션에는 손을 떼라고 알렸다(`handoff.md`의 "클라우드 세션이 인계할 때" 6과 다르게 갔다). `-m llm_portal`은 돌리지 않고 병합한다. 그 확인은 티켓 09가 로그인 모드 사이트의 실제 모델 사례를 더하며 다시 한다(티켓 09의 수용 기준을 읽었다).

CodeRabbit은 무료 리뷰 한도에 걸려 리뷰하지 못했다(PR 코멘트를 봤다). 그 축은 PR 본문에 적은 PR 직전 리뷰 둘이 대신한다. claude-review의 코멘트는 지적 없음이었다.

## 회고

후보 8개: 넘김 2, 회차 2, 기각 4.

- 넘김(사람만 할 수 있는 것, 외부 계정): 디자인 시스템 아티팩트가 이 계정에서는 다른 조직의 것이라 승인이 필요한 공유 읽기만 된다. 읽은 글이 컨텍스트에 그대로 실려 세션 컨텍스트가 인계 문턱을 크게 넘었고(크기의 몫은 어림), 판정 스크립트에 넣으려면 기록 파일에서 꺼내야 했다. 대기열 `design-system-artifact-belongs-to-previous-account`(1회차).
- 넘김(사람만 할 수 있는 것, 자격 증명): 클라우드 세션에 `ANTHROPIC_API_KEY`가 없어 `-m llm_portal`을 돌리지 못하고 병합한다. 대기열 `cloud-sessions-cannot-run-live-model-tests`(1회차).
- 회차: 넘긴 뒤 받은 병합 승인이 새 세션에 닿지 않는다. `handoff-drops-merge-approval` 5회차. 반영은 묻는 단계에 닿아 그때 넘김이다.
- 회차: PR 반영을 넘기는 지시문의 "시작 프롬프트"가 `/implement`로 남는다. `0577` 12회차.
- 기각: 사이트를 바꾼 뒤 첫 누름이 단추에 닿지 않던 결함은 e2e가 잡았다.
- 기각: `portal.css` 머리의 닫힌 목록은 셀프 리뷰가 잡은 것이라 리뷰가 제 몫을 했다.
- 기각: 작업 폴더를 옮기는 `cd`, 맨 `python3`, 뒤처진 채 푸시, 파이프 뒤의 판정 명령은 이미 있는 훅이 막거나 알렸다.
- 기각: 백그라운드 커밋이 도는 중에 "커밋하지 않은 변경"이라고 알린 Stop 훅은 이 저장소의 훅이 아니다.

## 다음

티켓 06은 끝났다. 남은 것은 07(로그인 시간이 끝난 뒤)과 08(로그인 서버에서도 함께 로그아웃)이고 둘 다 06만 기다린다(각 티켓의 Blocked by를 읽었다). 09는 07과 08 뒤다. 배포 안내의 "함께 로그아웃도 …" 문장은 08이 고친다.

## 병합 시점을 물음 (2026-12-30)

새 세션이 알려 왔다: 사용자가 그 세션에서 "PC에서 시험 돌리기"를 골랐다. 그 세션이 사용자의 PC에 붙은 것은 `get_session`으로 봤고, 시험을 아직 돌리지 않았다는 것은 그 세션의 말이다. 앞의 "병합도 진행해"와 갈려 넘긴 세션이 선택 화면으로 물었다. 앞 절의 "`-m llm_portal`은 돌리지 않고 병합한다"는 이 답으로 뒤집혔다.

> 선택한 답: "시험 통과 후 병합 (Recommended)"
> 그 설명: "PC에서 실제 모델 시험이 통과하고 자동 검사(CI)도 통과하면 이 세션이 병합합니다. 실패하면 병합하지 않고 알려 드립니다."

## 실제 모델 시험과 병합 전 마무리 (2026-12-30)

`-m llm_portal`은 PC에 붙은 새 세션이 사용자의 승인을 받아 돌렸고, 넘긴 세션에 결과를 알렸다(넘긴 세션은 그 실행을 직접 보지 못했다). 커밋 `6881e7e9`에서 `1 passed, 11346 deselected in 108.46s`, LLM 토큰 합계 6,997(입력 6,925, 출력 72), 트레이스 1개, 모델 호출 2건.

바로잡음: 위 "넘긴 뒤 받은 병합 지시" 절의 "claude-review의 코멘트는 지적 없음이었다"는 틀렸다. 첫 코멘트(06:49:02Z)에 [Minor] 1건(`pp-login` 클래스 이름)과 [Nit] 1건(`click`의 한계를 주석에 남기기)이 있었고, 뒤의 코멘트만 "지적 없음"이었다. 새 세션이 짚어 원문을 다시 읽었다. 둘 다 보류했고 까닭은 PR 코멘트에 남겼다.

`origin/dev`(`6db99ad`, #839)를 합친 판에서 `tools/run_checks.py`와 ruff 둘이 통과했다(실행).
