# 일지: 평가 결과 화면의 항목 표와 실행 패널 (answer-eval 21)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 사용자가 직접 친 말은 아래 "병합" 하나다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/21-items-tab-and-run-panel.md
>
> 다음 작업: .scratch/answer-eval/issues/21-items-tab-and-run-panel.md. 평가 결과 화면에 항목 표와 실행 기록을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 1.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/21-items-tab-and-run-panel.md
> 브랜치: feature/21-items-tab-and-run-panel
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0552-evaluation-result-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/22-verdict-screen.md, .scratch/answer-eval/issues/23-compare-screen-and-download-dialog.md
> 이어받을 상태: 나란히 도는 22·23이 같은 결과 화면 파일을 고칠 수 있어 나중에 병합하는 쪽이 dev를 합친다. 티켓 27(빈 평가 세트 단추)은 다른 세션이 돌고 있다. 일지 "다음" 5의 막대 표 반복과 EvaluationResult.tsx 길이는 표나 단추를 더할 때 함께 본다. 그 일지의 "대기열에 아직 적지 않은 회차" 표는 이 티켓에서 더하지 않는다. "클라우드 세션 중재" 세션의 안내: 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다)는 사용자의 PC 세션의 몫이라 다음 작업을 고를 때 열지 않는다. 그 PR이 dev에 병합되면 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

### 병합

PR을 연 뒤 CI를 기다리던 중에 사용자가 쳤다.

> 병합은 묻지 말고 진행해줘.

## 한 일

- 결과 화면에 "항목" 탭을 더했다. 거르기 단추(서버가 거르고 수를 센다), 세트에 든 검사의 열만 서는 항목 표, 50줄씩 늘려 보이는 "더 보기", 반복 평가의 회차 합치기("3번 가운데 2번 맞음")와 "한결같음" 열, 판정 칸의 판정한 모델이나 계정의 이름이다.
- 항목을 누르면 옆에 실행 패널이 선다. "검사" 묶음, 판정한 쪽, 지금의 실행 읽기 화면과 같은 부품의 이벤트, 시도 고르기, 기록이 없는 시도와 사라진 기록의 글이다. 연 패널은 주소(`?tab=items&item=…&try=…`)에 적는다.
- 표의 열은 평가 세트의 판(`GET /evaluation-sets/{set_id}`)을 읽어 정한다. 결과 줄만 보면 모두 실패한 검사의 열이 빠지기 때문이다.
- 티켓 메모의 쪽 나누기: 커서를 넣지 않고(`openapi.json`은 그대로) 명세의 문장을 고쳤다. "더 보기"는 화면에서 한다.
- 명세 "그린 화면과 달라지는 것"에 `run-live`의 줄 차례(서버가 주는 세트의 차례)를 더했다.
- 실행 패널의 포커스와 Esc를 `hooks/useSidePanel`로 뽑아 대화 화면의 `RunPanel`과 함께 쓴다.

## 셀프 리뷰

고정점 `acb6456a`(origin/dev와 HEAD가 같음), 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. Critical은 없었다.

- 고친 것
  - 항목 표의 판정 칸에 판정한 모델이나 계정의 이름이 없었다(명세 Major).
  - 반복 평가에서 그 항목에 없는 검사를 "세지 않음"(도구 실패면 "N번 도구 실패")으로 적었다(두 축 Major).
  - 명세에 끼운 문장이 "평가의 목록" 단락을 끊어 뒤의 응답 칸이 항목 목록의 것으로 읽혔다. "항목의 한 쪽"으로 옮겼다(표준 Major).
  - 부르면 안 되는 도구를 불렀다가 실패하면 어긴 것이 보이지 않았다. 반복 평가의 안내 문장이 빠졌다. 패널의 "못 찾음" 글이 그림과 달랐다. 검색 열이 있는 세트에서 근거 검사가 없는 항목의 도구 실패가 안 보였다. 거르기를 바꾸는 동안 표시가 없었다. 검사 결과 글의 도움 함수와 색 표가 두 파일에 겹쳤다(`CheckMark`와 `evaluationChecks`로 모았다). 시험 이름과 내용이 어긋난 것, `judgeModel`이 비었을 때의 조사, 근거 없는 주석 인용이다.
- 남긴 것
  - "실패" 거르기를 줄이 있는 상태로 누르는 페이지 시험은 없다(명세 축 Minor). 거르기 단추는 모두 같은 길이고, 기대와 다름·틀림·회차마다 다름·남은 것은 눌러 본다.
  - `run-live` 그림은 가장 최근에 끝난 것부터지만 서버는 세트의 차례로 준다. 명세 표에 적었다.
  - 항목 목록의 로딩과 실패를 `ReadSection` 없이 지었다. 화면 머리를 하나 더 세우지 않으려는 것이고, 실패 때 보인 줄을 지우는 행동은 페이지 시험이 본다.
  - 검색의 열이 없는 세트의 "검색 도구가 실패했다" 줄은 명세 "셈"이 도구 실패가 근거 검사 없는 항목에도 선다고 해 그대로 둔다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit`이 아무것도 내지 않았다) 대체 둘을 돌렸다. 둘 다 하위 에이전트가 했다.

- `/security-review`: 지적 없음. 코드 읽기 판정이다.
- `bug-perf-review`: 유효 2, 보류 1, 오탐 3. 셋 다 고쳤고, 고치기 전에 페이지 시험 셋이 빨간 것을 봤다.
  - 반복 평가에서 일부 회차만 검색 도구가 실패하면 "2번 적중"에 묻혔다(Major). 질문 아래에 회차를 적는다.
  - 패널이 먼저 읽은 목록이 낡아, 도는 평가에서 새로 시도가 생긴 항목을 "없다"고 적었다. 항목이 바뀌면 다시 읽고, 읽는 동안에는 "없다"를 적지 않는다.
  - 실패한 회차가 있으면 판정 칸이 "1번 실패"로 덮였다. 판정 칸은 덮지 않는다.

## 검사

- 첫 커밋 시도는 셋에 막혔다. e2e 파일의 서식, 실행 패널의 Esc 처리를 옮겨 깨진 변이 표(`.scratch/admin-login/probes/chat_read_mutations.toml`), pytest 1개 실패(`tests/widget_admin/test_startup_check.py`의 연결 수, 그 파일만 돌리면 10개 통과. 이 브랜치는 파이썬을 고치지 않았다).
- 둘째 시도는 web 검사의 브라우저 연결 끊김(`PasswordRuleList.stories.tsx`, 그 파일만 돌리면 통과)에 막혔고 셋째가 통과했다(`a78fc804`).
- `origin/dev`(`ba2f5b99`, #896)를 합친 뒤 `tools/run_checks.py`의 web 검사는 Vite의 `optimized dependencies changed. reloading` 뒤 시험 파일 47개를 불러오지 못했다. `pnpm -C web verify`를 다시 돌리면 327개 파일 6259개가 통과했다. 같은 실행의 pytest·pyright·경계와 ruff는 통과했다.
- 사진 비교 `visual:admin:update`: 새 사진 16장(항목 탭 넷), 바뀐 사진 26장(결과 화면에 "항목" 탭이 하나 늘었다). 320 폭의 실행 패널 사진은 고정된 패널을 긴 페이지 전체로 찍어 아래에 목록이 보인다.
- 관리 화면 e2e 26개 통과.
- LLM 시험은 `core`, `channel`, `evaluation`, `worker`를 고치지 않아 치지 않았다.

## 봇 회차

- claude-review 첫 회차: Critical과 Major는 없고 Minor 2, Nit 1.
  - 고친다: `ConnectedPanel`이 시도 고르기와 패널의 값 짓기를 한 함수에 들었다. `attemptOf`와 `panelData`로 뺐다(행동은 그대로이고 페이지 시험이 통과했다).
  - 보류: `evaluationChecks.ts`가 서버 `summary.py`의 셈 규칙을 한 번 더 적고 둘을 묶는 시험이 없다. 서버가 항목마다 한결같음을 주려면 계약(`openapi.json`)이 바뀐다. "다음"에 적는다.
  - 보류: `repeatCell`의 갈래가 얽혀 있다(Nit). 주석이 까닭을 적는다.
- CodeRabbit: 첫 요청이 OSS 한도에 걸려 리뷰가 없었다.

## 회고

후보 아홉: 승인 일곱(모두 회차), 기각 둘, 넘김 없음. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 출력). 이번 세션에서 반영한 것은 없다.

| 후보 | 판정 | 근거가 된 조건과 간 자리 |
|---|---|---|
| 전체 검사를 도는 커밋 뒤에 PR 직전 리뷰를 돌려 검사를 한 바퀴 더 돌았다 | 승인(회차) | `full-checks-started-before-pr-review` 2회차 |
| dev를 합친 뒤 web 검사가 모듈을 가져오지 못해 47개 파일 실패 | 승인(회차) | `storybook-module-fetch-fails-precommit` 5회차. 원인을 가르는 chore 조건이 찼다 |
| pre-commit의 브라우저 연결 끊김 | 승인(회차) | `storybook-browser-connection-drops-precommit` 8회차(dev를 합치며 다시 셈). chore 조건이 찼다 |
| 깊이가 다 찬 세션에 인계 계기가 거듭 옴 | 승인(회차) | `handoff-trigger-repeats-at-depth-limit` 18회차(dev를 합치며 다시 셈) |
| 클라우드의 디자인 시스템 확인이 데스크톱 도구를 전제한다 | 승인(회차) | `sync-skill-lacks-cloud-artifact-tools` 17회차 |
| 스킬의 `gh pr` 대신 `gh api`를 지음 | 승인(회차) | `skills-call-gh-pr-blocked-in-cloud` 23회차(dev를 합치며 다시 셈) |
| `bug-perf-review`가 호출 예산을 넘김 | 승인(회차) | `0214` 7회차 |
| 마지막에 고친 e2e 파일의 서식, 코드를 옮겨 깨진 변이 표 | 기각 | 커밋의 검사(prettier, `check-mutations`)가 그 자리에서 막았다 |
| 큰 heredoc, `cd`, 게이트에 파이프, 백그라운드 커밋 중 Stop 훅이 거듭 푸시를 시킴 | 기각 | 훅과 클라우드의 가드가 그 자리에서 알리거나 막았고 저장소의 것이 아닌 것은 고칠 자리가 없다 |

일지에만 남긴다: `tests/widget_admin/test_startup_check.py`의 연결 수가 전체 실행에서 한 번 1이었다(기대 0). 그 파일만 돌리면 10개 통과. 부하에서만 빨간 시간 시험으로 보아 닫힌 306의 종류로 둔다(어림).

## 다음

1. PR #900은 CI와 봇 회차를 마치면 병합한다(사용자가 묻지 말라고 했다).
2. 봇 리뷰에서 뒤로 넘긴 것: 화면의 셈 규칙(`evaluationChecks.ts`의 `counted`, `consistencyCell`)과 서버 `summary.py`의 `check_results`, `agreement`를 묶는 시험이 없다. 같은 입력으로 양쪽을 맞대거나 서버가 항목마다 한결같음을 주게 한다(뒤의 것은 `openapi.json`이 바뀐다).
3. 티켓 22(판정 화면)와 23(견주기와 내려받기)이 같은 결과 화면 파일을 고칠 수 있다. 나중에 병합하는 쪽이 dev를 합친다. 실행 패널의 "판정 보기" 단추는 22의 몫이다.
4. 대기열 `storybook-module-fetch-fails-precommit`과 `storybook-browser-connection-drops-precommit`이 다섯 번을 넘겼다. 그 항목의 "어디로" 줄대로 `diagnosing-bugs`로 원인을 먼저 가른다.
