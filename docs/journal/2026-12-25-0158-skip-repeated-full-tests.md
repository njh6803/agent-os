# 2026-12-25 커밋 직전에 손으로 돌리던 전체 시험을 뺀다 (harness skip-repeated-full-tests)

## 사용자 프롬프트

> 사용자: 여기도 개발 속도 저하 원인이 커밋 속도였는데. rag-engine 저장소는 "개발 속도 저하 원인과 커밋 속도" 세션에서 처리중이야. 여기는 뭐뭐 처리하고 있어?

> 사용자: rag-engine 저장소는 개발 속도 저하 원인과 커밋 속도 처리 하는 내용 3개는 여기랑 상관없어?

> 사용자: 병합 뒤 진행

마지막 답은 "그 PR이 병합되면 이 저장소에도 3번을 적용하고, 4번은 승인받을 결정 문서 초안까지 만들까요?"에 대한 것이다. "그 PR"은 문서만 바꾼 커밋의 검사를 줄인 PR 774이고 2026-12-25 01:54에 dev에 병합됐다. 3번은 커밋 직전에 손으로 전체 시험을 돌리는 단계를 빼는 일(이 티켓), 4번은 문서만 바꾼 PR의 CI를 줄이는 일이다. 4번은 초안을 승인받은 뒤에 따로 구현한다.

## 이 세션의 제목

`chore/skip-repeated-full-tests`

## 한 일

- `implement` 스킬의 끝 전체 실행 문단을 "전체 시험은 커밋이 한 번 돌린다"로 바꿨다. 커밋 전에 손으로 치는 것(닿는 시험 파일, 린트, 타입체크, 경계)과 커밋의 검사가 빨갈 때 할 일을 함께 적었다
- `CLAUDE.md` 검증 명령의 두 문장과 작업 규약 3, `tools/run_checks.py` 독스트링을 같은 뜻으로 맞췄다
- ADR 0035에 이력 2026-12-25 초안을 쓰고 본문 "나누는 자리"에 바뀜 표시를 하나 더 달았다. 이력 안에는 바뀜 표시를 달 수 없어(`.claude/rules/adr.md`) 이력 2026-10-19의 문장은 그대로 뒀다
- 대기열 `ticket-verify-boxes-before-gate`의 `어디로`를 고쳤다. 커밋 전에 볼 전체 결과가 없어졌기 때문이다
- 이 결정에 rag-engine의 같은 변경(그 저장소 PR 266, 2026-12-24 병합)의 문장을 `gh pr diff`로 읽어 본보기로 썼다

## 확인

- 카나리아 `implement_full_checks_runner.toml`을 새 문장에 맞춰 고치고 한 번 돌렸다. 실험군 3회차 가운데 2회차가 통과했고 대조군은 옛 문장을 답했다. 실패한 하나는 "없음"인데, 입력 토큰이 통과한 회차와 같고 생각 토큰이 0이었다(저장한 원본의 `usage`를 손으로 견줬다)
- `tools/check_adr_pointers.py`, `tools/check_instructions.py`, `tools/check_md_tables.py`(`CLAUDE.md`와 ADR 0035), `tools/run_checks.py`의 ruff 둘이 0으로 끝났다
- 옛 표현(`full test suite`, `끝의 전체`, `전체 스위트`)을 살아 있는 문서와 도구에서 grep했다. 옛 절차를 시키는 문장은 남지 않았다. 세 낱말이 그대로 걸리는 곳은 지난 일의 서술(`retro` 스킬), 시험의 입력 글(`tests/tools/test_hook_midturn_korean.py`), ADR의 지난 이력, 카나리아의 대조군 설명이다(이 줄은 셀프 리뷰가 짚어 고쳤다)

전체 시험은 손으로 돌리지 않았다. 이 티켓의 새 절차대로 커밋의 pre-commit이 돌린다.

## 4번 초안에 쓸 것 (문서만 바꾼 PR의 CI 줄이기)

이 세션이 읽거나 손으로 본 것이다. 초안은 아직 쓰지 않았다.

- 하려는 것: dev로 가는 PR이 문서만 바꿨으면 CI가 문서를 읽는 시험만 돌리고 화면 사진 비교 등을 건너뛴다. main으로 가는 PR과 push는 전체를 돈다. 대가는 빠진 시험의 실패가 병합 뒤 dev에서 드러난다는 것이다
- 부딪히는 결정: ADR 0035 이력 2026-12-24는 "전체 시험은 CI가 돌린다"와 "CI의 필수 검사 `verify`는 그대로라, 전체 시험이 빨간 PR은 병합이 막힌다"를 전제로 문서 커밋의 검사를 줄였다. 4번은 문서만 바꾼 PR에서 이 전제를 깬다. 초안이 이것을 다뤄야 한다
- `.github/workflows/ci.yml`에는 문서 전용 조건이 없다. push는 main과 dev에서 돌고 `cancel-in-progress: true`다. `verify`는 건너뛴 잡을 빨강으로 읽어(그 파일의 주석) 잡이 아니라 스텝을 건너뛰어야 한다. `e2e-standalone` 잡이 이미 `steps.gate.outputs.run`으로 스텝을 건너뛴다
- 문서 PR(`docs/answer-eval-tickets`)의 CI 한 번을 `gh run view`로 봤다. python 23분, visual 15분, web 4분, e2e-widget 3분, e2e·e2e-portal·e2e-widget-admin 각 2분이었다
- origin/dev의 최근 커밋 60개 가운데 21개가 문서(`docs/`·`.scratch/` 아래와 루트의 `.md`)만 바꿨다(2026-12-24에 손으로 셌다)
- 본보기: rag-engine PR 266(병합됨)의 `tools/ci_scope.py`, `.github/workflows/ci.yml`의 `scope` 잡, 그 저장소 ADR 0016의 이력. 그 판의 알려진 위험은 둘이다. PR의 base를 dev에서 main으로 바꾸면 좁힌 초록이 남는다. `cancel-in-progress`가 앞 dev 푸시 실행을 취소해 빨강이 다음 병합의 실행에 뜬다
- 이 저장소의 `repo_docs` 마커와 `tools/repo_docs.py`의 `is_document`를 CI의 판정에 다시 쓸 수 있을 것으로 본다(검토하지 않았다)

## 인계

세션 컨텍스트가 인계 문턱을 넘은 채 셀프 리뷰 직전에 왔다. 아무것도 커밋하지 않았다. 셀프 리뷰 서브에이전트는 띄우지 않았다.

```
다음 작업: .scratch/harness/issues/skip-repeated-full-tests.md. 커밋 직전에 손으로 전체 시험을 돌리는 단계를 구현 절차에서 뺀다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 커밋 직전에 손으로 돌리던 전체 시험을 빼는 일을 셀프 리뷰부터 잇는다
브랜치: chore/skip-repeated-full-tests
모델: Opus 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-0158-skip-repeated-full-tests.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review, 고정점 origin/dev)부터 한다. 구현과 카나리아는 마쳤고 티켓의 수용 기준 칸은 아직 표시하지 않았다. ADR 0035 이력 2026-12-25는 사용자가 보지 않은 초안이다. 일지는 docs/journal/2026-12-25-0158-skip-repeated-full-tests.md
확인할 선행 조건: 커밋과 전체 시험은 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 시작 신호를 받은 뒤 돌리고, 끝나면 "슬롯 반납"을 보낸다. 이 세션은 차례를 청하지 않았다
이번 요청 범위: 사용자의 말은 "병합 뒤 진행"이고, "그 PR이 병합되면 이 저장소에도 3번을 적용하고, 4번은 승인받을 결정 문서 초안까지 만들까요?"에 대한 답이다. 커밋·PR·병합을 사용자가 따로 말한 적은 없고, 앞 세션이 3번은 PR을 열어 병합까지 진행한다고 알렸다. 병합은 사용자가 ADR 0035 이력 초안을 승인한 뒤에 한다. 3번 뒤에는 4번(문서만 바꾼 PR의 CI 줄이기)의 ADR 초안을 써서 보이는 데까지다. 4번의 구현은 사용자가 그 초안을 승인하기 전에 시작하지 않는다
```

open-session을 부른다 2026-12-24T17:03:19Z

## 셀프 리뷰 (이어받은 세션)

범위는 base `b047701a`(그때의 origin/dev), 커밋 0개, 고친 파일 6개, 미추적 2개다. 두 서브에이전트는 시험을 돌리지 않았다.

### 표준 축의 보고 (Critical 0, Major 1, Minor 3, Nit 2)

- Major: `CLAUDE.md`의 게이트 문단은 린트·타입체크·경계까지 커밋 결과로 갈음한다고 하고 작업 규약 3은 그것을 치라고 해 서로 어긋난다. 규약 3의 "만"은 web 검사와 `-m llm` 계열을 뺀 것으로 읽힌다. 손 검사 목록이 세 곳에 복제돼 이미 갈렸다
- Minor: "전체 시험은 커밋이 한 번 돌린다"는 문서만 바꾼 커밋에서 거짓이다. 대기열 `ticket-verify-boxes-before-gate`의 새 `어디로`가 막으려던 실수(결과를 보기 전의 `[x]`)를 규칙으로 만든다. 티켓 수용 기준 3은 `.claude/rules/adr.md` 때문에 채울 수 없다
- Nit: 위 "확인"의 grep 결과 문장이 틀렸다. `CLAUDE.md` 테스트 줄의 "이것 대신"이 무엇을 가리키는지 흐리다

### 명세 축의 보고 (Critical 0, Major 2, Minor 5, Nit 2)

- Major: 검증 칸을 표시하는 때가 비어 있고 대기열의 새 처방이 틀렸다(표준 축 Minor와 같은 자리). ADR 새 이력의 "PR 직전 리뷰와 PR의 봇 리뷰가 그 고침을 본다"가 대가를 줄여 말한다. 뒤의 층은 표준 축과 명세 축을 맡지 않는다
- Minor: 표준 축 Major와 같은 어긋남, 문서만 바꾼 커밋의 예외, 손으로 돌리면 초록인 실패에 할 일이 없는 것, 실행 시간 안내가 `implement`와 `CLAUDE.md`에서 갈리는 것, 수용 기준 3
- Nit: grep 결과 문장, 카나리아의 질문은 문장 둘을 묻는데 `expect`는 첫 문장만 본다

### 고친 것

- 손 검사 목록의 원천을 `CLAUDE.md` 작업 규약 3 하나로 두고 `implement`는 그것을 가리킨다. 커밋 전에 치는 것은 빨강을 일찍 보려는 것이고 판정은 커밋의 결과라고 갈랐다
- 문서만 바꾼 커밋의 예외를 `implement`, ADR 결정 문장, `tools/run_checks.py` 독스트링에 적었다
- 커밋에서만 나는 실패의 할 일과 검증 칸을 표시하는 때를 `implement`와 ADR에 적고, 대기열 `ticket-verify-boxes-before-gate`를 닫았다
- ADR의 대가 둘을 고쳤다. 새로 쓴 사실 문장이라 PR 직전 리뷰에 밀 주장으로 넘긴다: "뒤에 오는 리뷰(PR 직전 리뷰와 PR의 봇)는 보안, 버그, 성능, 유지보수성, 층 경계를 맡고, 셀프 리뷰가 보는 표준 문서와 티켓의 요구에 맞는지는 맡지 않는다", "2분 넘게 걸린 커밋 251번 가운데 80번이 이미 실패했고, 그 가운데 35번은 시간에 걸리는 시험 파일만의 실패였다", "검사를 빼지 않고 전부 다시 돌기 때문에 게이트는 느슨해지지 않는다", "그 커밋은 대개 문서만 바꿔 줄인 검사만 돈다"
- `CLAUDE.md` 테스트 줄의 시간 안내를 `timeout` 600000에서 백그라운드로 바꾸고 "이것 대신"을 명령 이름으로 적었다
- 티켓 수용 기준 3과 위 "확인"의 문장
- 리뷰가 내지 않은 것 하나: 앞 판이 `canary/claude_md_precommit_gate.toml`이 찾는 문장("커밋 직전의 그 다섯은 그 커밋의 pre-commit 결과로 갈음한다")을 지웠다. 문장을 되살렸다

### 남긴 것

- 카나리아의 `expect`가 첫 문장만 보는 것(Nit). 이 명세가 재는 것은 문단이 새 세션에 실리는지이고, 첫 문장만으로 새 판과 옛 판이 갈린다

### 다시 돌린 것

- `tools/check_instructions.py`, `tools/check_adr_pointers.py`, `tools/check_md_tables.py`(`CLAUDE.md`와 ADR 0035), `ruff check .`, `ruff format --check .`, `lint-imports`가 0으로 끝났다
- 카나리아 둘을 다시 돌렸다. `claude_md_precommit_gate.toml`은 통과 4다. `implement_full_checks_runner.toml`은 실험군 3회차 가운데 2회차가 통과했고, "없음" 하나는 앞 세션과 같은 꼴이다(입력 토큰이 통과 회차와 4토큰 안쪽, 생각 토큰 0)
- 나머지는 커밋의 pre-commit으로 갈음한다

## 첫 커밋

`082562b4`가 한 번에 pre-commit을 지났다. 훅 전부를 더해 12분 35초였고, 러너 안에서는 pytest 714.1초, web-verify 449.6초였다. `Skipped`는 헌법 판 검사 하나다(헌법 파일을 고치지 않았다).

이 티켓의 새 절차를 이 티켓에 그대로 썼다. 전체 시험을 손으로 돌리지 않았고, 커밋의 결과가 첫 전체 결과다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5로 `082562b4`를 봤다(`--committed --base origin/dev`, 파일 9개). `review_completed`, 지적 0건, 종료 코드 0이다. 좌석은 `Seat: not assigned`(`Plan: Free`)였다. CLI에는 주장을 넘기는 인자가 없어, 셀프 리뷰를 반영하며 새로 쓴 문장 넷(위 "고친 것")을 따로 겨냥해 보지는 못했다.

251번·80번·35번·15.5분은 일지 2026-12-24-1829-docs-only-commit-light-checks.md의 "잰 것"과 맞는 것을 grep으로 봤다. 나머지 문장은 PR의 봇이 본다.

## 둘째 인계 (PR 연 뒤)

세션 제목은 `chore/skip-repeated-full-tests`였다. 이 세션이 새로 받은 사용자의 말은 없다. ADR 0035 이력 2026-12-25 초안을 쉬운 말로 요약해 보이고 확정해도 되는지 두 번 물었고, 답은 아직 없다.

- PR 776(base dev)을 승인 전에 열었다. 승인을 기다리는 동안 봇이 초안까지 보게 하려는 것이다. 티켓이 in-progress라 CI의 `ticket` 검사는 빨갈 것으로 본다. `@coderabbitai review`는 남기지 않았다
- 첫 커밋의 차례는 중재 세션에 반납했다. 커밋하지 않은 것은 이 일지와 대기열 `ticket-verify-boxes-before-gate`의 인용 고침 둘이다

```
다음 작업: .scratch/harness/issues/skip-repeated-full-tests.md. 커밋 직전에 손으로 전체 시험을 돌리는 단계를 구현 절차에서 뺀다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 커밋 직전에 손으로 돌리던 전체 시험을 빼는 일을 PR 776의 봇 회차부터 잇는다
브랜치: chore/skip-repeated-full-tests
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-0158-skip-repeated-full-tests.md
이어받을 상태: 인계: PR 연 뒤. PR 776의 next-session merge.md 2(봇 회차)부터 한다. 첫 @coderabbitai review 코멘트도 아직 남기지 않았다. 사용자는 ADR 0035 이력 2026-12-25 초안을 아직 승인하지 않았다. 앞 세션이 요약을 보이고 물었으나 답이 없다. 승인이 티켓의 수용 기준이라 티켓이 in-progress이고, 그래서 CI의 ticket 검사가 빨간 것은 예상한 것이다. 승인을 받으면 문서 커밋 하나로 ADR의 "초안이다" 줄을 승인 기록으로 바꾸고, 티켓의 칸과 done, uv run python tools/plan_table.py가 만든 plan.md, 커밋하지 않은 일지와 대기열 ticket-verify-boxes-before-gate의 인용 고침을 함께 싣는다. 일지는 docs/journal/2026-12-25-0158-skip-repeated-full-tests.md
확인할 선행 조건: 커밋과 전체 시험은 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 시작 신호를 받은 뒤 돌리고, 끝나면 "슬롯 반납"을 보낸다. 첫 커밋의 차례는 반납했고 다음 차례는 청하지 않았다. PR 772도 CLAUDE.md를 고치므로 먼저 병합됐으면 충돌을 본다
이번 요청 범위: 사용자의 말은 "병합 뒤 진행"이고, "그 PR이 병합되면 이 저장소에도 3번을 적용하고, 4번은 승인받을 결정 문서 초안까지 만들까요?"에 대한 답이다. 커밋·PR·병합을 사용자가 따로 말한 적은 없고, 앞 세션이 3번은 PR을 열어 병합까지 진행한다고 알렸다. 병합은 사용자가 ADR 0035 이력 초안을 승인한 뒤에 한다. 3번 뒤에는 4번(문서만 바꾼 PR의 CI 줄이기)의 ADR 초안을 써서 보이는 데까지다. 재료는 일지의 "4번 초안에 쓸 것"에 있다. 4번의 구현은 사용자가 그 초안을 승인하기 전에 시작하지 않는다
```

open-session을 부른다 2026-12-24T19:39:35Z

## 봇 회차 (셋째 세션)

- CI는 `ticket`과 그것을 묶는 `verify`만 빨갰고 나머지 검사는 통과하거나 건너뛰었다(`tools/wait_ci.py 776`의 출력). `ticket`의 빨강은 예상한 것이다
- claude-review 첫 회차는 Minor 둘이다. 둘 다 고치지 않았고 까닭은 PR 776의 코멘트 "리뷰 처리"에 적었다
- CodeRabbit은 19:44:20Z의 요청에 "Review limit reached"로 답해 리뷰하지 않았다(`gh api repos/njh6803/agent-os/issues/776/comments`를 손으로 봤다). 한도가 풀리면 다시 요청한다
- ADR 0035 이력 2026-12-25 초안의 승인을 다시 물었다
- 20:09:52Z에 다시 요청한 CodeRabbit이 Minor 하나를 냈다(ADR 0035의 새 이력. 문서만 바꾸는 티켓은 "코드를 담은 커밋"이 없어 검증 칸을 표시할 때가 없다). 타당해 ADR 초안, `implement`, 대기열 항목의 문장에 "(문서만 바꾸는 티켓은 그 문서 커밋)"을 더했다
- `.claude/`를 고치게 되어 앞서 까닭으로 든 비용이 없어졌으므로, claude-review의 문단 나누기 지적도 반영했다. 커밋에서 실패했을 때와 검증 칸을 표시하는 때를 따로 문단으로 뗐다
- 카나리아 `implement_full_checks_runner.toml`을 다시 돌려 통과 4, 실패 0이었다(`tools/canary.py`의 집계 줄)
