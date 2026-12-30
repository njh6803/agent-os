# 일지: 로그인 시간이 끝나면 다시 로그인하거나 로그인 없이 계속한다 (portal-login 07)

## 사용자 프롬프트 (원문)

새 세션을 연 프롬프트(next-session 지시문). 이 세션에서 사용자가 더 한 말은 없었다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login/issues/07-expired-login-continues-without-login.md
>
> 다음 작업: .scratch/portal-login/issues/07-expired-login-continues-without-login.md. 로그인 시간이 끝난 뒤의 처리
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1
> 시작 프롬프트: /implement .scratch/portal-login/issues/07-expired-login-continues-without-login.md
> 브랜치: feature/07-expired-login-continues-without-login
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-2131-login-mode-sites-show-the-widget.md의 "다음", .scratch/portal-login/issues/08-logout-at-the-login-server-too.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

이 세션의 제목은 `feature/07-expired-login-continues-without-login`이다.

## 한 일

- 페이지 스크립트(`web/apps/portal/browser/portal.ts`): 위젯이 준 까닭을 토큰 끝점의 본문 `{"reason":"<까닭>"}`과 `Content-Type: application/json`으로 싣는다. 갱신한 뒤 다시 보낼 때도 같은 본문이고, 까닭이 없으면 본문 없이 간다. 고지 확인을 기록하는 끝점에는 싣지 않는다.
- 서버(`server/handler.ts`): 둘 다 사이트의 로그인 상태가 끝남일 때만 `continue-anonymous`를 읽어 로그인 상태 쿠키를 지우고 로그인하지 않은 사람의 답을 낸다. 본문의 상한은 256바이트로 정했다(가장 긴 까닭의 본문이 32바이트다. 셀프 리뷰 명세 축이 세었다).
- 시험: 처리기 시험, e2e 사례 셋(ID 토큰 만료 뒤 다시 로그인, 정한 길이, 로그인 없이 계속), 가짜 로그인 서버의 ID 토큰 수명 쿠키, 로그인 상태가 ID 토큰 만료에 끝나는 항목과 사이트 `short`.
- 변이 표 `.scratch/portal-login/probes/expired_login_mutations.toml`을 더했고, 토큰 요청 줄을 원문으로 든 `.scratch/pilot-portal/probes/acknowledge_mutations.toml`의 변이 하나를 새 줄에 맞췄다.

## 본 것

- 디자인 시스템 확인(`/sync-design-system 확인`, `hook_web_edit_check`가 시켰다): 판정 `clean`, 결정 `continue`(실행). `read_file`이 거부해 `read_shared_artifact`로 읽었고 글로 온 파일을 세션 기록에서 스크립트로 꺼냈다. 크기가 도구가 알려 준 값과 같았다(손으로 봤다).
- e2e를 페이지 스크립트를 고치기 전에 돌려 "로그인 없이 계속" 사례만 빨강이고 `login.e2e.ts`의 나머지 22건이 초록인 것을 봤다. 고친 뒤 23건이 초록이었다(실행).

## 검사

- 커밋 `1ef04ff`의 pre-commit이 통과했다(pytest와 web-verify 포함, 실행).
- 그 앞의 시도 하나는 `web-verify`에서 `apps/widget/components/pages/WidgetFailures.test.tsx`의 "띠의 숫자는 매초 줄고 …" 사례 하나가 빨갰다(5619건 중 1건). 그 파일만 돌리면 55건이 통과했고, 코드를 고치지 않고 다시 커밋하니 통과했다. 이 브랜치는 위젯 코드를 고치지 않았다.
- 변이 열(`expired_login_mutations.toml`)은 모두 기대대로 빨강이었다. `acknowledge_mutations.toml`의 1번도 빨강이었다(실행).
- **아직 안 돌렸다:** 위젯 테스트 페이지 e2e 전체(`login.e2e.ts`만 돌렸다), 위젯 관리 화면 e2e, `-m llm_portal`.

## 리뷰

### 셀프 리뷰 (`/code-review`, 고정점 `885f2de9`, 스테이지된 9파일, 커밋 0개, 미추적 0개)

- 명세 축: 빠진 요구와 범위 넘침 없음. 지적은 이 변경이 거짓으로 만든 주석 둘(`server/serve.ts`, `e2e/sites.ts` 머리). 둘 다 고쳤다.
- 표준 축: 위의 둘, 프로브 README에 새 표의 줄 없음, `login.e2e.ts`의 401 주석이 부정확함. 넷 다 고쳤다.
- 판단 항목: playwright 변이 표지 `Received: 1`이 너무 넓다(로케이터와 기대 줄을 더해 그 둘만 다시 돌렸다). e2e의 ID 토큰 수명 20초는 로그인부터 첫 질문까지 그 안이어야 해 느린 CI에서 흔들릴 수 있다. 흔들리면 빨강 쪽이라 남겨 두었다.
- PR 직전 리뷰에 밀 주장: `serve.ts`의 "본문을 쓰는 끝점은 토큰 끝점과 위젯 관리 서버가 부르는 안쪽 길들이다. 토큰 끝점은 처리기가 더 작은 상한을 둔다.", `e2e/sites.ts`의 "익명과 로그인 둘 다 되는 사이트 셋, 로그인만 되는 사이트 둘. 다섯 모두 위젯에 로그인 단추가 선다", "보고서 주소는 `first` 와 `mixed` 만 적는다."

### PR 직전 리뷰 (이어받은 세션)

CodeRabbit CLI 가 컨테이너에 없어(`command not found`) 대체 둘을 돌렸다.

- `/security-review`(기준 `6adcf06`, `d24ba52` 까지): High·Medium 발견 없음. 서브태스크가 교차 사이트 요청, 권한 우회, 쿠키 지우기, 본문 처리, 페이지 스크립트를 코드로 따라갔다. 발견이 없어 거짓 양성을 가르는 서브태스크는 띄우지 않았다.

- `bug-perf-review` 서브에이전트(기준 `6adcf06`, 13파일): 지적 0건. 밀 주장 넷이 코드와 맞다고 보고했고, 처리기 시험 가운데 관련 21건을 돌렸다고 보고했다(서브에이전트의 보고, 본 세션은 다시 돌리지 않았다).

## 인계 (`커밋 뒤`)

세션 컨텍스트가 인계 문턱을 넘어 새 클라우드 세션에 넘긴다. 커밋 `1ef04ff` 뒤에 `origin/dev`(`6adcf06`, 문서와 프로브 스크립트)를 충돌 없이 합쳤고(`15fb5d1`), 합친 판에서 `uv run python tools/run_checks.py`, ruff 둘, `tools/sibling_overlap.py`가 통과했다(실행).

남은 일은 아래 차례다.

1. 위젯 테스트 페이지 e2e 전체(`pnpm -C web/apps/portal exec playwright test --trace off`)와 위젯 관리 화면 e2e(`pnpm -C web/apps/widget-admin-ui exec playwright test --trace off`). 테스트 데이터베이스(`docker compose -f compose.test.yaml up -d --wait`)가 필요하다.
2. `-m llm_portal`. 클라우드 방식은 `docs/constitution/operations.md`의 LLM 테스트 절이다. 이 세션의 컨테이너에는 `mcp-server-everything`이 없었고 `AGENT_OS_ANTHROPIC_KEY`는 값이 있었다.
3. 티켓을 `done`으로 바꾸고 체크박스를 표시한다. `uv run python tools/plan_table.py`를 돌려 같은 커밋에 싣는다. 08과 09가 남아 기능 계획의 끝 줄은 적지 않는다. 운영자가 손댈 것은 없다(느낌표 없음).
4. PR 직전 리뷰(리뷰 파이프라인 2)와 PR, 봇 회차.
5. 병합은 사용자에게 먼저 묻는다.

## 이어받은 세션 (검사와 PR)

이 세션도 next-session 지시문으로 열었다. 지시문의 범위는 "PR과 병합까지. 병합은 사용자에게 먼저 묻는다"이고, 사용자가 더 한 말은 여기까지 없었다.

- 위젯 테스트 페이지 e2e 전체 80건이 통과했다(실행).
- 위젯 관리 화면 e2e 13건이 통과했다(실행).
- `-m llm_portal` 1건이 통과했다(실행). LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.
- 컨테이너에 `mcp-server-everything` 2.3.0 을 전역에 깔고 돌렸다.

## 인계 (`PR 연 뒤`)

PR #853(base `dev`)을 열었고 세션 컨텍스트가 인계 문턱을 넘어 새 클라우드 세션에 넘긴다. 넘기는 세션의 제목은 `feature/07-expired-login-continues-without-login` 이었다.

- 남은 일은 `merge.md` 2(봇 회차)부터다. `@coderabbitai review` 코멘트는 아직 남기지 않았고 PR 활동 구독도 하지 않았다.
- 병합은 사용자에게 먼저 묻는다.
- 사용자가 아직 답하지 않은 질문은 없다. 사용자 PC 에 붙은 적은 없다.
- 이 PR 은 `cloud-session-clone-has-no-origin-head` 대기열 항목에 한 줄을 더했다. 열린 PR #835, #849 도 같은 파일을 고치고, #850 은 위젯 테스트 페이지의 같은 파일들을 고친다(`tools/sibling_overlap.py` 의 출력). 나중에 병합하는 쪽이 글자 충돌을 푼다.

## 회고 때 셀 것

- 화면 모양을 바꾸지 않는 변경(위젯 테스트 페이지의 서버와 시험 파일)에도 `hook_web_edit_check`가 디자인 시스템 확인을 시켰고, 클라우드의 공유 읽기가 컨텍스트를 수십만 토큰 늘렸다. 이 세션이 인계 문턱을 크게 넘은 가장 큰 몫으로 본다(토큰을 갈래별로 재지 않았다, 어림).
- 위젯 초읽기 시험이 전체 실행에서 한 번 빨갰다(위 "검사").

## 회고

후보 여섯을 냈다. 승인 셋, 기각 셋, 넘김 없음. 새 훅·검사를 더하는 조건(다섯 번째이거나 손상)을 채운 것은 없어 `tools/hook_report.py` 는 돌리지 않았다. 만료할 항목은 없었다(`tools/queue_open_rows.py` 실행).

| 후보 | 판정 | 근거 |
|---|---|---|
| 클라우드 클론에 `origin/HEAD` 가 없어 `/security-review` 전에 손으로 세웠다 | 승인(회차) | 열린 항목이 처방한 사건. `cloud-session-clone-has-no-origin-head` 21회차 |
| 화면 모양을 바꾸지 않는 서버·시험 편집에 `hook_web_edit_check` 가 디자인 시스템 확인을 시켰다 | 승인(회차) | 만료한 항목의 재발. 새 항목 `web-edit-hook-flags-server-code-again`(4회차). 훅이 `web/apps/<앱>/` 아래를 모두 화면 코드로 보는 것은 그 파일의 코드를 읽었다 |
| 새 변이 표를 더하며 `probes/README.md` 표의 줄을 빠뜨렸다 | 승인(회차) | `probes/` 를 열 때 실리는 규칙을 어겨 리뷰가 잡았다. 새 항목 `probe-readme-row-missing-for-new-mutation-table`(1회차). 같은 일을 다룬 항목은 찾지 못했다 |
| 위젯 초읽기 시험이 전체 실행에서 한 번 빨갰다 | 기각 | 부하에서 빨간 시간 시험은 닫힌 종류 항목 306 이 새 사례를 일지에만 적게 한다 |
| 공유 읽기가 컨텍스트를 크게 늘려 인계 문턱을 넘었다 | 기각 | `design-system-artifact-belongs-to-previous-account` 를 사용자가 그대로 두기로 정해 닫았다 |
| 셀프 리뷰가 잡은 거짓 주석 둘, 401 주석, 넓은 변이 표지 | 기각 | 리뷰가 제 몫을 했다. 표지의 너비는 리뷰의 판단 항목이었다 |

## 다음

1. PR #853 의 봇 회차를 지난 뒤, 사용자에게 물어 병합한다.
2. portal-login 09(실제 모델 확인과 배포 안내)는 07 과 08 이 모두 병합돼야 시작한다. 08 은 나란히 도는 세션의 PR #850 이 열려 있다(2026-12-30 에 `gh api` 로 봤다). 나중에 병합하는 쪽은 `web/apps/portal` 의 글자 충돌을 풀 수 있다.
