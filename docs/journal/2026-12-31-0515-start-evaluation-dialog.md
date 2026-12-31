# 2026-12-31 (05:15 UTC) 평가를 네 단계로 골라 시작하는 창을 만든다 (answer-eval 19)

브랜치 `feature/19-start-evaluation-dialog`(기준 `origin/dev` `19023059`), 클라우드 세션이라 새 클론에서 시작했고 워크트리는 만들지 않았다. next-session 지시문이 연 새 세션이다.

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 세션에서 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/19-start-evaluation-dialog.md
>
> 다음 작업: .scratch/answer-eval/issues/19-start-evaluation-dialog.md. 평가를 네 단계로 골라 시작하는 창을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/19-start-evaluation-dialog.md
> 브랜치: feature/19-start-evaluation-dialog
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0122-evals-menu-and-home-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/20-result-summary-and-conditions-tabs.md, .scratch/answer-eval/issues/17-upload-and-read-evaluation-set-screen.md
> 이어받을 상태: 나란히 도는 17·20과 answer-eval 15(평가 견주기, 다른 세션)가 같은 파일을 고칠 수 있어, 나중에 병합하는 쪽이 dev를 합친다. 끝나거나 막히면 session_01HXNnb4JxVWNTa2QYcPeaBz에 짧은 메시지 하나를 보낸다. "클라우드 세션 중재" 세션이 보낸 안내: 아래 둘은 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. (1) 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py). (2) 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- 첫 화면의 머리에 '평가 시작' 단추를 달고, 네 단계 시작 창(`StartEvaluationDialog`, `StartConfirm`, `StartToolsField`)을 만들었다. 서버와 `openapi.json`은 고치지 않았다. 창이 읽는 것은 모두 있던 경로다.
- 관리 화면 e2e에 worker를 끈 채 화면에서 시작해 켠 뒤 끝난 것을 보는 흐름을 더했다. 테스트는 다른 프로세스라 준비(`e2e/stack.ts`)가 worker를 끄고 켜는 루프백 HTTP를 연다.
- 페이지 시험 `EvalsPage.start.test.tsx`, 스토리 8개와 그 사진, 평가 첫 화면의 사진(머리에 단추가 늘었다), 변이 표 `start_dialog_mutations.toml`.

## 디자인 시스템 확인

`/sync-design-system 확인`: `clean`, 결정은 `continue`. 아티팩트가 지금 계정의 조직 밖이라 `read_file`이 거절했고 `read_shared_artifact`로 읽었다. 받은 파일 19개는 이 세션의 기록에서 뽑아 저장해 서버가 알려 준 크기와 맞댔다.

## 셀프 리뷰

기준 `19023059`, 커밋 0개, 파일은 고친 것과 새것(사진 제외). 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 둘 다 Critical·Major는 없었다.

- 명세 축 Minor: (1) 320 폭 사진에는 worker 알림이 잘린다(주석이 거짓). (2) 판을 고르지 않은 채라 창이 열린 동안 새 판이 저장되면 판이 말없이 바뀌고, 그사이 에이전트나 모델이 꺼지면 4단계 단추가 까닭 없이 꺼진다. (3) 읽기에 실패하면 고르는 칸까지 사라진다. (4) 시작 요청 중에도 '수정'이 눌려 창을 닫을 수 있다. (5) 두 연결의 같은 이름 도구가 확인에 "search, search"가 된다. (6) Nit: 고른 에이전트가 목록에서 사라지면 `<select>`가 다른 값을 보일 수 있다(추정).
- 명세 축 사실 주장: (7) 가짜 값 파일 머리의 "시험과 스토리"는 거짓이다. (8) 변이 표 머리의 "묶음 > 이름"은 두 표지에 맞지 않는다. (9) 'Esc'로 닫는 길을 시험이 밟지 않고, 시험 머리의 "HTTP 만 MSW"와 달리 권한 함수도 바꾼다.
- 표준 축 Minor: `destinationOf`의 불리언 칸 `external`, 창의 다시 읽기 실패 시험 없음, 시험 제목 조각인 변이 표지, 위의 (7)(1), Enter 두 번에 대한 주석을 밟는 시험 없음. Nit: `channel.ts` 머리, `SelectField`의 "`TextField`와 같은 상태의 색"(라벨은 다르다), `toolKey` 중복.

### 고친 것과 남긴 것

- 고친 것. 먼저 시험 5개(판 고정, 확인 단계의 단추, 목록에서 사라진 에이전트, 같은 이름 도구, 보내는 중의 '수정')를 더해 `EvalsPage.start.test.tsx`에서 5개 실패를 본 뒤 고쳤다.
  - 명세 (2): 처음 읽은 판을 `EvalsPage`가 잡아 둔다. 확인 단계의 '평가 시작'은 그사이 꺼진 것이 있어도 살아 있고 서버의 글을 보인다.
  - 명세 (4)(5)(6): 보내는 동안 '수정'을 죽인다. 같은 이름의 도구가 둘이면 `이름(연결)`로 적는다. 고른 에이전트가 사라지면 빈 자리를 보인다.
  - 명세 (1)과 표준: `WorkerAbsent` 스토리 주석을 320 폭에서 참이게 고쳤다. 명세 (7)(8)(9)와 표준: 가짜 값 파일 머리, 변이 표의 표지(그 시험의 FAIL 줄 머리로 바꿨다)와 머리, 시험 머리, `channel.ts` 머리, `SelectField` 주석.
  - 표준: `destinationOf`의 불리언 칸을 `"external" | "server"`와 표로 바꿨다. 다시 읽다 실패하는 사례, Enter 두 번, Esc의 시험을 더했다(이 셋은 구현이 먼저라 빨강을 보지 않았다). `ToolNames`의 key는 `toolKey`를 쓴다. "Enter를 두 번" 주석은 key가 하는 일로 고쳐 적었다.
  - 변이 표에 새 네 곳을 더해 12개를 돌렸고 모두 빨강이었다.
- 남긴 것. 명세 (3)(읽기에 실패하면 고르는 칸까지 사라진다)은 `.claude/rules/web-admin.md`의 "실패만 보인다"를 따른 것이라 그대로 두었다. 창을 닫고 다시 열면 다시 읽는다. 스토리와 시험의 매니페스트 모양이 되풀이되는 것(표준)은 다른 스토리들이 자기 값을 두는 모양과 같아 두었다.
- 다시 돌린 것: `typecheck`, `lint`, `format`, 평가 화면의 스토리, 평가 e2e(2개 통과), 평가 화면의 사진 비교가 모두 0으로 끝났다. 페이지 시험은 89개 통과(고친 직후).

## 검사

- `pnpm -C web visual:admin`(전체 한 번, 고치기 전): 새 스토리의 정답 없음과 평가 첫 화면의 머리 단추 때문에 27개 실패, 263개 통과. 평가 두 묶음만 `visual:admin:update`로 다시 만들고 사진을 골라 열어 봤다. 고친 뒤 그 두 묶음만 다시 비교했다.
- 첫 커밋 `d445db45` 의 pre-commit 은 돈 검사가 모두 통과했다(커밋 기록의 `pytest`, `web-verify`, `pyright` 등이 Passed. ruff 둘은 `.py` 가 없어 Skipped).

## 인계 (`커밋 뒤`, 2026-12-31)

세션 컨텍스트가 인계 문턱을 넘어 남은 일을 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/19-start-evaluation-dialog` 였다. **병합은 사용자에게 먼저 묻는다.**

- 이 세션에서 사용자가 직접 친 말은 없고, 답을 기다리는 질문도 없다. 사용자의 PC에 붙어 있지 않았고, 새 세션이 이어 쓸 스크래치패드 파일은 없다.
- 남은 일(차례대로):
  1. 관리 화면 e2e 전체(`pnpm -C web/apps/admin exec playwright test`). 평가 둘(`evals`)만 돌렸는데 준비(`e2e/stack.ts`)를 고쳤다. 테스트 데이터베이스 컨테이너가 있어야 한다.
  2. 티켓 19의 체크박스를 채우고 `Status: done` 으로 바꾼 뒤 `tools/plan_table.py` 를 돌려 커밋한다(기능의 마지막 티켓이 아니다).
  3. `origin/dev` 를 합친다(#871, #872 가 더 들어왔다). 열린 PR #878 이 `.scratch/answer-eval/probes/README.md` 를 함께 고쳐 글자 충돌이 날 수 있다(`tools/sibling_overlap.py` 의 출력).
  4. PR 직전 리뷰, dev 로 PR, 봇 회차, 병합은 사용자에게 묻는다.
- PR 본문에 적을 것: 바뀐 사진(시작 창의 새 정답과 평가 첫 화면의 머리 단추), e2e 준비가 worker 를 끄고 켜는 길, 셀프 리뷰에서 남긴 것.
- 일이 끝나거나 막히면 `session_01HXNnb4JxVWNTa2QYcPeaBz` 에 짧은 메시지 하나를 보낸다.
