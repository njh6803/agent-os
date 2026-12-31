# 일지: 판정 화면 (answer-eval 22)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 세션에서 사용자가 직접 친 말은 이 기록 때까지 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/22-verdict-screen.md
>
> 다음 작업: .scratch/answer-eval/issues/22-verdict-screen.md. 판정 화면을 만든다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/22-verdict-screen.md
> 브랜치: feature/22-verdict-screen
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0552-evaluation-result-screen.md의 "다음" 절. 나란히 도는 티켓 .scratch/answer-eval/issues/21-items-tab-and-run-panel.md, .scratch/answer-eval/issues/23-compare-screen-and-download-dialog.md
> 이어받을 상태: 나란히 도는 21·23이 같은 결과 화면 파일을 고칠 수 있어 나중에 병합하는 쪽이 dev를 합친다. 티켓 27(빈 평가 세트 단추)은 다른 세션이 돌고 있다. "클라우드 세션 중재" 세션의 안내: 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다)는 사용자의 PC 세션의 몫이라 다음 작업을 고를 때 열지 않는다. 그 PR이 dev에 병합되면 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

PR #901을 연 뒤 사용자가 채팅에 직접 친 말(위의 "병합은 사용자에게 먼저 묻는다"를 거둔다):

> 병합은 묻지 말고 진행해줘.

## 한 일

- `/evals/<평가>/judge` 판정 화면을 만들었다. 답의 목록(거르기 넷), 질문·답·판정 기준·검색한 조각·다른 도구의 결과, 모델의 판정과 사람의 판정, "저장하고 다음"과 되돌리기, 글쇠 1~4와 Ctrl+Enter, 모든 답을 사람이 봤을 때의 화면이다. 거르기와 연 답은 주소의 질의에 적는다.
- 결과 화면 머리에 "판정 보기"를 달았다(판정 기준이 든 세트만). 디자인 시스템에 링크 단추가 없어 앱의 `ButtonLink`를 지었다.
- 답의 줄은 서버의 커서를 끝까지 따라가 한 번에 모은다("저장하고 다음"이 목록의 차례를 따른다).
- 관리 화면 e2e 준비에 OpenAI 호환 가짜 판정 모델을 더하고, 판정을 고치면 결과 화면의 정답률과 사람이 본 수가 바뀌는 흐름을 더했다.
- 명세 "그린 화면과 달라지는 것"에 두 줄을 더했다(사용자에게 묻지 않고 정했다): 왼쪽 목록의 줄은 지금 세는 판정(맞음·틀림·판정 없음)을 보이고, 끝난 화면의 숫자 표는 결과 화면과 같은 글을 쓴다.
- 앞 티켓의 변이 표 `evaluation_result_mutations.toml`의 원문 하나를 `slotWords`의 새 칸에 맞춰 고쳤다.

## 셀프 리뷰

고정점 `acb6456a`, 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. Critical과 Major는 없었다.

- 고친 것: 저장이 가는 동안 다른 답으로 가면 입력이 말없이 사라짐(이전·건너뛰기·목록 이동을 막음). 저절로 연 첫 답이 주소에 남지 않음. 다시 돌리는 중인 평가에서 끝난 화면이 뜸. 조각의 펼침이 다음 답으로 넘어감. 되돌리기 자리와 좁은 폭의 단추 차례가 그림과 다름. 끝난 화면의 글을 결과 화면과 "같은 줄"이라고 넓게 적음(명세와 주석). `done` 불리언 칸과 `boolean | null` 목록 상태를 문자열 유니온으로. 두 쓰기 훅의 같은 다시 읽기를 `thenReload`로 뽑음. 주석 넷(가짜 값을 쓰는 곳, `judgeChoices`를 부르는 곳, 쪽 수, `ButtonLink`의 근거 ADR)과 `Writable`의 이름·주석.
- 남긴 것: 스토리가 페이지 시험과 따로 답의 값을 짓는다(가짜 서버 파일이 `msw/node`를 불러 스토리에서 못 쓴다). `ButtonLink`의 클래스는 디자인 시스템 `Button`의 사본이다. 페이지 시험은 구현 앞에 썼지만 빨강을 구현 앞에서 보지는 않았고, 변이 표로 봤다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`command -v coderabbit`, `cr` 모두 없음) 대체 둘을 돌렸다.

- `/security-review`(고정점 `ba2f5b99`, 커밋 `3d6eee38`): 신뢰도 높은 취약점 없음. 서브에이전트가 코드를 읽기만 했고 실행하지 않았다. 모델이 쓴 답은 디자인 시스템의 `Markdown`(원시 HTML을 그리지 않는다)으로, 나머지 글은 React 글자로만 그리고, `?show=`는 네 값만 통과하며, 쓰기는 응답의 `run_id`를 쓴다고 적었다.
- `bug-perf-review`: Major 3, Minor 1. 셋은 그 서브에이전트가 재현했다. 고치기 전에 시험 넷을 더해 빨강을 보고 고쳤다.
  - 고친 것: 평가가 답 목록보다 늦게 오면 끝난 평가에서도 첫 답이 열림(평가를 읽는 동안에는 주소를 적지 않는다). 저장 중 거르기를 바꾸면 다른 답이 열리고 입력이 사라짐(거르기도 막는다). 화면을 떠난 뒤 저장이 끝나면 그 화면의 주소에 `?answer=`가 붙음(그때 여는 답이 저장한 답일 때만 옮긴다). 전에 본 거르기의 낡은 캐시에서 첫 답을 고름(평가 세트 판 읽기처럼 읽기 번호를 열쇠에 넣었다).
  - 남긴 것(Minor): 저장할 때마다 목록의 모든 쪽을 다시 읽고 나서 다음 답으로 간다. 걸리는 시간은 재지 않았다. 200줄까지는 요청 하나라 값이 작다고 어림하고, 고치려면 저장한 줄만 캐시에서 바꾸는 낙관적 갱신이 필요하다.
  - 셀프 리뷰 뒤의 새 주장 넷 가운데 "저장이 가는 동안에는 다른 답으로 가지 않는다"가 거짓이었고(거르기가 열려 있었다) 위에서 고쳤다.

## 티켓 닫기

- `origin/dev`(`3b3b5589`, 문서와 올리기 산출 목록)를 합쳤고 충돌은 없었다. `tools/sibling_overlap.py`는 종료 0이고, 열린 PR #900(answer-eval 21)이 결과 화면의 파일(`EvaluationResult.tsx`, `evaluationText.ts`, `api/evaluations/index.ts`, `hooks/queries/evaluations/index.ts`, `evals.e2e.ts`, 명세, 결과 화면 사진)을 함께 고친다. 나중에 병합하는 쪽이 `dev`를 합친다.
- 티켓 22의 칸 열둘을 표시하고 `done`으로 바꿨다. answer-eval에 열린 티켓이 남아 `**끝:**` 줄은 적지 않았다. 올릴 때 손댈 것은 없어 PR 제목에 느낌표를 붙이지 않는다.

## 회고

후보 열: 승인 여섯(모두 회차), 기각 넷, 넘김 없음. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`의 출력).

| 후보 | 판정 | 근거가 된 조건과 간 자리 |
|---|---|---|
| web-verify가 스토리 파일을 불러오지 못해(`Failed to fetch dynamically imported module`) 첫 커밋이 막힘 | 승인(회차) | `storybook-module-fetch-fails-precommit` 6회차(dev를 합치며 다시 셈). 그 항목의 "어디로"대로 `diagnosing-bugs`로 원인을 가르는 chore 조건이 찼다 |
| 페이지 시험을 구현 앞에 썼지만 빨강을 보지 않음(표준 축이 잡음) | 승인(회차) | 원칙 II. `web-test-red-not-seen-before-impl` 6회차 |
| 변이 표를 `expect_output` 없이 먼저 돌림 | 승인(회차) | `mutation-table-checked-late` 20회차(dev를 두 번 합치며 다시 셈) |
| 세션 깊이가 8/8인데 커밋마다 인계 계기가 옴 | 승인(회차) | `handoff-trigger-repeats-at-depth-limit` 20회차(dev를 합치며 다시 셈) |
| 디자인 시스템 확인이 `read_file` 거절 뒤 권한 요청을 거침 | 승인(회차) | `sync-skill-lacks-cloud-artifact-tools` 19회차(dev를 합치며 다시 셈) |
| 리뷰를 고치고 스레드에 답한 동작이 코드와 달랐음(초안이 칸 셋을 모두 복사) | 승인(회차) | `0347` 18회차 |
| 다시 읽기를 새 파일로 뽑아 앞 티켓의 변이 표 원문이 사라짐 | 기각 | pre-commit의 `mutate.py --staged`가 그 자리에서 막았다 |
| PR 직전 리뷰가 셀프 리뷰를 지난 Major 셋을 냄 | 기각 | 리뷰가 제 몫을 했다. 셋 다 시험과 변이로 고정했다 |
| 맨 `python3`, `cd`, 큰 heredoc, 게이트에 파이프 | 기각 | 막는 훅과 경고 훅이 그 자리에서 알렸다 |
| 커밋이 도는 동안 "커밋하고 푸시하라"는 Stop 훅이 옴 | 기각 | 저장소의 훅이 아니다(`.claude`와 `tools`에서 그 문구를 찾지 못했다). 클라우드 환경의 설정이다 |

## 봇 회차 (PR #901)

- claude-review 첫 회차: 지적 없음.
- CodeRabbit 첫 회차(무료 한도에 한 번 걸려 4분 뒤 다시 요청했다): Minor 6. 여섯 다 맞아 고쳤다. 고치기 전에 시험을 더해 빨강을 봤다.
  - 다른 사람의 저장을 다시 읽으면 고치던 칸이 덮임(손댄 칸은 그대로 두고, 자기 저장·되돌리기가 끝나면 적힌 판정을 따른다).
  - 저장이 가는 동안 칸과 글쇠를 받음(잠갔다).
  - 평가를 읽지 못했거나 목록을 읽는 동안에도 첫 답을 주소에 적음. 평가를 읽는 중인지로 가르는 조건은 SWR이 캐시의 값을 다시 읽기를 늦게 시작해 새지 않는 조건이 못 됐다(시험에서 찍어 봤다). 대신 사람이 아직 보지 않은 답이 있는 목록을 성공해 읽었을 때만 적는다.
  - e2e의 정답률 단언 `toContainText("0%")`가 `50%`도 통과시킴. 주소 단언 `/judge$`가 덧붙는 `?answer=`와 부딪침.
- 변이 표는 20개가 모두 기대대로였다. `pnpm -C web lint`, `typecheck`, 평가 e2e(`evals.e2e.ts`)가 통과했다(각 명령의 종료 코드 0).
- CodeRabbit이 초안 수정에 답글을 더했다. 첫 수정 때 칸 셋을 모두 초안에 복사해, 손대지 않은 칸이 다른 사람의 저장을 따르지 않는다는 지적이었다. 맞는 지적이었고, 스레드에 "손댄 칸만 초안으로 든다"고 답한 것이 코드와 달랐다. 둘째 회차라 Minor는 보류할 수 있었지만 앞서 한 말을 참으로 만드는 고침이라 반영했다. 시험을 먼저 더해 빨강을 봤고, 초안을 손댄 칸만 담게(`Partial<Values>`) 바꿨다. 변이 표는 21개가 모두 기대대로였다.

## 다음

1. PR #901을 CI와 봇 회차가 끝나면 병합한다(사용자가 승인했다). 끝나거나 막히면 이 일을 연 세션(`get_session`의 `parent_session_id`, `session_01HXNnb7DKFVUKN2wmfRhRif`)에 짧은 메시지 하나를 보낸다.
2. 뒤로 넘긴 일: 저장할 때마다 판정 목록의 모든 쪽을 다시 읽는다(PR 직전 `bug-perf-review`의 Minor). 답이 200개를 넘는 평가에서 느려지면 저장한 줄만 캐시에서 바꾼다.
3. PR #900(answer-eval 21)이 먼저 병합되어 `dev`를 합쳤고 결과 화면의 사진을 다시 찍었다(`visual:admin:update` 338개, 평가 e2e 6개 통과). `EvaluationResult.tsx`의 머리 주석 충돌은 두 설명을 합쳤다. 더 할 일은 없다.
4. PR #902(answer-eval 23)도 먼저 병합되어 `dev`를 한 번 더 합쳤다. 머리 단추는 그림의 순서대로 "견주기", "내려받기", "판정 보기", 상태 단추다. 결과 화면의 사진을 다시 찍었다. 더 할 일은 없다.
5. 뒤로 넘긴 일(CodeRabbit 둘째 회차의 Minor): 답 목록이나 평가를 다시 읽다 실패하면 판정 폼이 지워져 저장하지 않은 입력이 사라진다. 저장된 판정은 바뀌지 않는다. 초안을 `EvaluationJudge`가 답마다 들도록 올리면 되지만 변경이 커서(Heavy lift) 이번 PR에서는 하지 않았다. 읽기 실패 때 보인 것을 지우는 것은 관리 화면의 규칙이라 그대로 둔다.
6. 뒤로 넘긴 일(CodeRabbit 셋째 회차의 Minor): 판정 화면에서 Ctrl+Enter를 계속 누르면 반복 `keydown`이 저장 뒤 열린 다음 답에도 닿는다. 그 답에 이미 사람 판정이 있으면 같은 값이 다시 저장되어 저장한 계정과 때가 바뀐다. `JudgePanel.tsx`의 핸들러에서 `event.repeat`이면 기본 동작만 막고 저장하지 않게 하면 된다.
7. "클라우드 세션 중재" 세션의 안내를 다음 지시문에 옮긴다(위 지시문 원문의 대기열 `run-checks-out-of-memory-with-parallel-sessions`). 그 PR이 dev에 병합되면 끝난다.

## 검사

- 변이 `verdict_screen_mutations.toml` 13개, `evaluation_result_mutations.toml` 13개가 모두 기대대로였다.
- `pnpm -C web lint`, `typecheck` 통과, `vitest`의 `pages`·`admin-storybook-*` 가운데 `apps/admin/components` 1022개 통과(리뷰 반영 뒤).
- `/sync-design-system 확인`: `clean`, `continue`. 서브에이전트에게 맡겼고 `read_shared_artifact`로 읽어 권한 요청이 한 번 떴다.
- 리뷰 반영 뒤 `visual:admin:update` 330개, 관리 화면 e2e 전체 26개 통과(각 명령의 종료 코드 0). 그 뒤 `origin/dev`(`ba2f5b99`)로 빨리 감았다. 그 커밋이 디자인 시스템의 `Markdown`을 고쳐, 관리 화면 사진은 빨리 감은 뒤에 다시 비교하지 않았다(CI의 `visual` 잡이 본다).
- PR 직전 리뷰를 고친 뒤 `verdict_screen_mutations.toml` 17개가 모두 기대대로였고, 관리 화면 e2e 26개와 `visual:admin`(정답을 갱신하지 않은 비교) 330개가 통과했다(각 명령의 종료 코드 0). 빨리 감은 `Markdown` 고침 위에서 비교한 값이다.
- 첫 커밋 시도는 둘로 막혔다. 다시 읽기를 `reload.ts`로 뽑으며 `evals_home_mutations.toml`의 원문 하나가 사라졌고(고쳤고 8개 모두 기대대로), `web-verify`는 스토리 파일을 불러오지 못하는 오류(`Failed to fetch dynamically imported module`)가 났다. 그 네 스토리 프로젝트만 돌리면 490개가 통과해 코드를 고치지 않았다. 부하 때문이라는 것은 어림이다.
