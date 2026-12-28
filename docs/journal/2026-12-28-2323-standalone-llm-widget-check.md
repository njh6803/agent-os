# 2026-12-28 (23:23) 단독 배포 실제 모델 시험의 낡은 위젯 속성 확인을 고친다 (harness standalone-llm-widget-check)

브랜치 `chore/standalone-llm-widget-check`, 워크트리 `.claude/worktrees/standalone-llm-widget-check`, 기준 `origin/dev` `b496edf6`. 모델 Sonnet 5.6 / high. 이 세션의 제목은 `chore/standalone-llm-widget-check`였다.

## 사용자 프롬프트

지시문으로 연 세션이다. 첫 메시지(붙여 넣은 글)에서 일을 정한 줄은 아래와 같다.

> 사용자: 단독 배포 실제 모델 시험의 낡은 위젯 속성 확인을 티켓 .scratch/harness/issues/standalone-llm-widget-check.md로 쓰고 고친다
>
> 다음 작업: .scratch/harness/issues/standalone-llm-widget-check.md. 단독 배포 실제 모델 시험(calc.llm.ts)의 낡은 위젯 속성 확인을 고친다
>
> 이번 요청 범위: PR과 병합까지

## 한 것

- `tidy-checkouts`: 주 체크아웃 dev를 `2dabdfdb`에서 `b496edf6`으로 당기고 `03-proxy-log-drops-login-query` 워크트리와 브랜치를 지웠다. 등록 없는 폴더 `elegant-dijkstra-aaddb9`는 커밋에 없는 `grep.exe.stackdump`가 있어 남겼다.
- 티켓 `.scratch/harness/issues/standalone-llm-widget-check.md`를 `in-progress`로 썼다.
- `calc.llm.ts`의 옛 `agent` 속성 확인을 셋으로 바꿨다. 위젯이 받은 `/widget-settings/calc` 응답의 `agent`, 위젯 요소의 `site` 속성, 위젯이 그린 제목 "계산 에이전트"다. 제목 상수 `CALC_HEADING`은 `env.ts`에 두고 `stack.ts`의 계산 사이트가 함께 쓴다.
- 워크트리에 `pnpm -C web install --frozen-lockfile`을 쳤다. 파이썬 `.venv`는 아직 없다.
- `pnpm -C web lint`, `format`, `typecheck`를 손으로 돌려 통과를 봤다.

## 결정

- 옛 확인이 보려던 것("계산 사이트의 위젯이 calc 에이전트를 가리킨다")은 지금 위젯 설정의 `agent`가 정하므로, 화면 속성만이 아니라 설정 응답을 함께 본다. 설정에 `agent` 칸이 있는 것은 `web/packages/widget-ui/src/lib/widgetSettings.ts`를 읽었다.

## 아직 안 한 것

넘긴 세션이 남긴 것은 셀프 리뷰, 고친 시험 실행, 커밋, PR, 병합, 회고, 다음 지시문이었다. 이어받은 세션이 한 것은 아래 절이다.

## 셀프 리뷰 (이어받은 세션)

기준 `b496edf6`, 고친 파일 셋, 커밋 0개, 미추적 둘. 표준 축은 sonnet·high 서브에이전트, 명세 축은 본 세션 모델의 서브에이전트가 봤다.

표준 축: Critical·Major 없음.

- Minor(고침): 티켓이 "사이트 설정"이라고 썼다. `CONTEXT.md`의 **위젯 설정** 항목이 피하라고 한 말이라 "위젯 설정"으로 바꿨다.
- Nit(고침): `calc.llm.ts`의 토큰 끝점 주소에 남은 `calc` 글자를 `CALC_SITE`로 바꿨다.
- Nit(고침): 머리 주석의 "지만 본다"가 화면 확인까지 가리키는 것으로 읽혀 "실행은"을 붙였다.

명세 축: 빠진 것·범위 넘침 없음.

- 틀린 구현(중간, 고침): 요소에 `agent` 속성이 다시 붙으면 위젯이 설정의 `agent`를 쓰지 않아(`web/apps/widget/lib/resolve.ts`를 읽었다) 새 단언 셋이 모두 통과한 채 옛 확인이 잡던 것을 놓친다. `not.toHaveAttribute("agent", /.*/u)`를 더했다. 같은 확인은 `web/apps/portal/e2e/portal.e2e.ts`가 이미 한다. 그래서 위 "한 것"의 확인은 셋에서 넷이 됐다.
- 용어 지적("사이트 설정")은 표준 축 것과 같고 위에서 고쳤다.

반영 뒤에 `pnpm -C web lint`, `format`, `typecheck`를 다시 손으로 돌려 통과를 봤다.

## 슬롯 대기

"커밋 실패 중재 처리" 세션에 슬롯을 요청했고, 그 세션의 답(2026-12-28 23:36 무렵 받음)은 단독 배포 `llm` 시험과 커밋이 05:15 안팎이라는 것이었다. 그때까지 이미지 빌드, compose, 시험, 커밋은 시작하지 않는다. 신호는 PC 차례만 뜻한다. 그 답에 든 조건: 훅을 건너뛰지 않고, 자기 compose 프로젝트만 내리며 `agent-os-test-postgres`는 내리지 않고, 인계받는 세션에도 알린다. 차례는 07:51 무렵 왔다.

## 검사

- 단독 배포 `llm` 프로젝트(지시문의 명령, `--project=llm`): 1 passed, 종료 0, 2026-12-29 07:52:29~07:57:43(이미지 빌드 포함 5.2분, 시험 자체 7.8초). 명령 출력에서 옮겼다. `origin/dev`가 `b496edf6`인 채였다.
- 모델 토큰 수는 재지 않았다. 이 시험은 토큰 합계 줄을 찍지 않는다(출력에 없었다).
- 시험 뒤 `docker ps -a`에 이 시험의 컨테이너는 없었다.

## 회고

후보 셋: 승인 1, 기각 2. 넘긴 것은 없다. 이미 열린 항목의 회차 하나를 더했다.

- **승인:** CI가 돌지 않는 시험의 화면 확인이 낡았다. 사건은 이 티켓 자체다. 층은 CI가 도는 시험으로 옮기는 것이고 되돌림은 PR 하나다. 더하는 것이라 대기열 `standalone-llm-screen-check-never-run`(1회차).
- **기각:** 티켓이 용어집이 피하라고 한 "사이트 설정"을 썼다. `CODING_STANDARDS.md`의 리뷰 관점을 어겨 셀프 리뷰 표준 축이 잡은 것이라 리뷰가 제 몫을 했다. 피하는 말에는 흔한 낱말이 많아 검사로 옮기면 거짓 양성이 난다고 본다(어림).
- **기각:** 새 단언 셋이 옛 판정의 일부를 풀었다. `code-review` 명세 축의 "옮기는 변경의 옛 판정"이 잡았다.
- **회차:** 이 세션도 티켓 PR 하나를 병합하려고 `merge.md`를 통째로 읽어 약 2.4만 자를 실었다(PostToolUse 알림). `merge-md-read-whole-for-ticket-merge` 26회차.

## 다음

이 티켓에서 뒤로 넘긴 일은 없다. 다음 작업은 병합 뒤 `next-session` 결정표로 고른다. 회고 대기열에 회차 5 이상인 열린 항목이 있다(`tools/queue_open_rows.py`의 출력).

## 인계

세션 컨텍스트가 문턱을 넘은 채 셀프 리뷰 직전에 와서 새 세션에 넘긴다. 넘기는 세션의 제목은 바꾸기 전에 `chore/standalone-llm-widget-check`였다.

```
단독 배포 실제 모델 시험의 낡은 위젯 속성 확인을 티켓 .scratch/harness/issues/standalone-llm-widget-check.md로 쓰고 고친다

다음 작업: .scratch/harness/issues/standalone-llm-widget-check.md. 단독 배포 실제 모델 시험(calc.llm.ts)의 낡은 위젯 속성 확인을 고친다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 단독 배포 실제 모델 시험의 낡은 위젯 속성 확인을 티켓 .scratch/harness/issues/standalone-llm-widget-check.md로 쓰고 고친다
브랜치: chore/standalone-llm-widget-check
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-28-2323-standalone-llm-widget-check.md
이어받을 상태: 인계: 셀프 리뷰 직전. 일지는 docs/journal/2026-12-28-2323-standalone-llm-widget-check.md. 워크트리에 커밋하지 않은 변경이 있다(티켓 in-progress, calc.llm.ts, env.ts, stack.ts, 일지). pnpm install과 web lint·format·typecheck는 끝냈다. 남은 것은 셀프 리뷰(/code-review, 기준 origin/dev. 서브에이전트는 시험과 docker를 돌리지 않는다), 고친 시험 실행(아직 한 번도 돌리지 않았다. 명령은 AGENT_OS_STANDALONE_LLM=1 pnpm -C web/packages/e2e-standalone exec node --env-file C:/project/agent/.env ./node_modules/@playwright/test/cli.js test --project=llm 이고 이 명령도 돌려 보지 않았다), 티켓 done과 일지를 실은 커밋, dev로 가는 PR, 병합(워크트리 사본의 .claude/skills/next-session/merge.md의 "워크트리에서 병합할 때"), 회고, 다음 지시문이다. 무거운 실행(커밋, run_checks, pytest·vitest, web verify, e2e, 이미지 빌드, compose, 서브에이전트가 돌리는 것도)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 신호를 받고 돌린 뒤, 커밋 해시와 걸린 시간을 적어 "슬롯 반납"을 보낸다. 문서만 든 커밋도 든다. 병합 뒤에 여는 세션의 지시문에도 이 차례를 적는다. 훅은 건너뛰지 않고 커밋 제목은 72자 이하다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-28T14:23:42Z
