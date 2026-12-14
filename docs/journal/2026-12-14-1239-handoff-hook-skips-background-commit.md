# 2026-12-14 (12:39) 백그라운드로 띄운 커밋 직후의 인계 계기를 끝 알림 뒤에 열도록 바꾼다 (harness handoff-hook-skips-background-commit)

브랜치 `chore/handoff-hook-skips-background-commit`, 워크트리 `.claude/worktrees/handoff-hook-skips-background-commit`(기준 `origin/dev` `c36e0636f`). 모델 Sonnet 5.5. 나란히 여는 네 세션 가운데 둘째다.

## 사용자 프롬프트

> 사용자: 대기열 handoff-trigger-before-background-commit-ends를 티켓 .scratch/harness/issues/handoff-hook-skips-background-commit.md로 쓰고 한다

지시문의 이번 요청 범위는 "PR과 병합까지"다. 지시문은 "Bash의 `run_in_background`로 띄운 git commit 직후에는 인계 계기를 내지 않고, 커밋이 끝났다는 알림 뒤에 내게 한다(훅이 판정하기 어려우면 handoff.md에 한 줄을 적는다)"고 적었다.

## 한 일

- 티켓을 쓰고 시험부터 짰다(`tests/tools/test_hook_handoff.py`). 고치기 전 코드에서는 `background_context_for`를 import하지 못해 모듈 전체가 빨갰다(손으로 봤다).
- `tools/hook_handoff.py`: 경계가 `커밋 뒤`이고 호출 입력의 `run_in_background`가 `true`이면 인계 지시 대신 "커밋이 아직 끝나지 않았다. 지금은 `handoff.md`를 열지 않고, 끝 알림을 받아 성공했으면 그때 연다"는 문장을 낸다. 이 문장은 Stop 알림의 표지(`mark_handed_off`)를 만들지 않는다.
- 지시문의 "계기를 내지 않고"를 글자 그대로 따르지 않았다. 훅은 끝 알림 뒤에 다시 오지 않아(메커니즘으로 읽었고, 본 것은 대기열 항목 26회차 하나다. 셀프 리뷰가 29회차는 근거가 아님을 짚었다) 침묵하면 계기가 영영 나지 않는다. 끝 알림 뒤에 내려면 훅이 아니라 모델이 스스로 돌아와야 하므로, 계기를 미룬다는 문장으로 바꿨다.
- 지시문의 괄호("훅이 판정하기 어려우면 handoff.md에 한 줄")는 적지 않았다. 훅이 판정할 수 있고, `handoff.md`는 카나리아 명세 일곱 개(`next_session_handoff_*.toml`)의 원천이라 고치면 `claude -p` 세션을 일곱 번 돌려야 한다(`tools/sibling_overlap.py`가 알렸다). 처음에는 한 문단을 적었다가 그 알림을 보고 되돌렸다.
- `tools/hook_payloads.toml`에 백그라운드 커밋 사례 하나를 더했다.

## 검증(여기까지의 결과)

- `uv run pytest tests/tools/test_hook_handoff.py -q`: 63건 통과(손으로 쳤다).
- `uv run python tools/run_hooks.py`: 페이로드 190건, 어긋남 0건(손으로 쳤다).
- `uv run ruff check`와 `ruff format`은 두 파이썬 파일에서 통과했다(손으로 쳤다).

## 못 본 것

- 앞의 `&`나 `nohup`으로 셸이 직접 백그라운드에 보낸 커밋과, 포그라운드로 띄웠다가 시간 제한으로 백그라운드로 넘어간 호출은 `run_in_background`가 없어 알아보지 못한다. 앞의 것은 시험으로 고정했고 뒤의 것은 재지 않았다.
- 주 체크아웃이 아직 옛 훅이라, 이 PR이 병합되고 주 체크아웃을 당기기 전까지 새 세션의 훅은 옛 판으로 돈다(`.claude/rules/tools.md`).
- 같은 파일을 고치는 대기열 518과 `tools/hook_payloads.toml`을 고칠 `probe-round-marked-measured-unconditionally`는 이번에 열지 않았다. 이 PR이 병합된 뒤 다음 chore에서 고른다.

## 검증(셀프 리뷰 반영 뒤, 이어받은 세션)

- `uv run pytest tests/tools/test_hook_handoff.py -q`: 65건 통과(손으로 쳤다).
- `uv run ruff check .`와 `uv run ruff format --check .`: 통과(손으로 쳤다).
- `uv run python tools/run_checks.py`(33분 6초): run-hooks 포함 열 검사 통과, pytest는 9620건 통과에 3건 실패(시간 시험. 홀로 다시 돌리니 7건 통과). 자세한 줄은 티켓의 "검증"에 있다(손으로 쳤다).
- `uv run python tools/sibling_overlap.py`: 번호 겹침과 함께 고친 파일 없음(손으로 쳤다).

## 셀프 리뷰(이어받은 세션)

범위: 고정점 `c36e0636f`(HEAD와 같다. 커밋 0개), 수정 4개와 미추적 2개(티켓과 이 일지). 표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 확정 표준 위반과 Critical은 없었다.

고친 것(지적마다 판정):
- 근거 서술 과장(두 축이 같이 짚음). "훅이 끝 알림 뒤에 다시 오지 않는다"를 26회차·29회차가 손으로 봤다고 썼는데, 대기열 항목 원문을 열어 보니 29회차는 계기가 알림 전에 왔고 커밋이 실패했다는 것만 적었고, 26회차는 컨텍스트 압축과 섞였다. 독스트링·티켓·일지·대기열 닫기 줄을 "메커니즘으로 읽었고 본 것은 26회차 하나"로 고쳤다.
- 같은 모양의 `follow` 구가 두 함수에 있던 것(Duplicated Code)을 `follow_clause`로 뽑았다.
- 미룬 문장에 `context_for`의 "그 파일의 인계하지 않는 때에 들면 넘기지 않고 잇는다"가 없어, 곁 세션이나 `인계: 커밋 뒤` 지시문이면 "성공했으면 연다"가 인계 지시로 읽힐 수 있었다(Nit). 문장에 더하고 시험 하나로 고정했다.
- `셀프 리뷰 직전`이 `run_in_background`가 참이어도 그대로라는 수용 기준 3을 `gh pr create`만 대 보던 시험에 Skill 호출 시험을 더해 고정했다(Nit).
- 독스트링 못 보는 것에 셋을 더했다. 모델이 끝 알림 뒤에 정말 파일을 여는지, 실제 훅 페이로드에 `run_in_background`가 실리는지, `git commit && gh pr create`를 백그라운드로 띄우면 `PR 연 뒤`의 지시(봇 회차)가 문장에 없다는 것.

남긴 것과 이유:
- 모델이 미룬 문장을 따르는지(표준 축이 갈래 밟기에서 Major로 봤다). 재려면 `claude -p` 세션으로 백그라운드 커밋과 끝 알림을 흉내 내야 하고 카나리아 명세를 더하는 일이라 이 티켓 밖이다. 거짓으로 닫지 않으려고 대기열 닫기 줄과 독스트링에 "재지 않았다"를 적었다. 다음 chore 후보다.
- 실제 훅 페이로드에 `run_in_background`가 실리는지(명세 축이 Minor로 봤다). 저장소에 실제 기록이 없고, 이 세션도 훅이 받은 입력을 잡지 못한다. 못 보는 것에 적었다.
- `handoff_decision`의 `tuple[str, bool]`(Primitive Obsession, Nit). 호출자가 하나(`main`)라 이름 있는 타입을 만들지 않았다.
- 압축이 끼는 갈래의 독스트링 한 줄은 못 보는 것의 첫 항목에 이미 넣었다.

다시 돌린 명령: `uv run pytest tests/tools/test_hook_handoff.py -q` 65건 통과, `ruff check`와 `ruff format --check` 통과(모두 손으로 쳤다). 전체 검사는 아래 검증에 적는다.

## 인계(셀프 리뷰 직전)

컨텍스트가 인계 문턱을 넘은 채 `셀프 리뷰 직전` 경계에 와서(`code-review`를 부르자 훅이 알렸다. 242,897 토큰) 새 세션에 넘긴다. 이 세션의 제목은 넘기기 전 `chore/handoff-hook-skips-background-commit`이다. 커밋하지 않았고 `## 다음`도 쓰지 않았다. 새 세션이 이 파일을 이어 쓰고 커밋한다.

이 세션이 번복하거나 고친 것: `handoff.md`에 더했던 문단을 되돌렸다(위 "한 일"). 그 밖의 번복은 없다.

전체 검사 `uv run python tools/run_checks.py`를 백그라운드로 띄웠다가 끝나기 전에 TaskStop으로 멈췄다. 이 세션의 결과는 없다. 새 세션이 셀프 리뷰 반영 뒤 다시 돌린다.

남은 일(새 세션이 차례로 한다).

1. 셀프 리뷰(`/code-review`, 고정점은 `git merge-base origin/dev HEAD`)와 반영. 명세는 티켓 `.scratch/harness/issues/handoff-hook-skips-background-commit.md`이다. 리뷰어에게 넘길 밀 주장: "침묵하지 않은 까닭은 훅이 끝 알림 뒤에 다시 오지 않아서다"(대기열 항목 26회차·29회차가 적은 것을 읽었고 재지 않았다), `handoff.md`를 고치지 않은 까닭(카나리아 명세 일곱 개의 원천이라 고치면 `claude -p` 세션을 일곱 번 돌려야 한다, `tools/sibling_overlap.py`의 알림), `run_in_background`가 참(`True`)일 때만 센다는 것.
2. 티켓의 마지막 수용 기준(검증 명령이 모두 초록이다)을 `uv run python tools/run_checks.py`(Bash `timeout` 600000이나 백그라운드)로 채운다. ruff 둘은 따로 친다. 이 세션의 `pytest` 63건과 `run_hooks` 190건 결과는 위 "검증"에 있다.
3. 커밋(pre-commit이 손으로 치는 다섯을 갈음), PR(`harness handoff-hook-skips-background-commit`), 병합(`merge.md`의 "워크트리에서 병합할 때"). 병합 뒤 대기열 518과 `probe-round-marked-measured-unconditionally`는 다음 chore에서 고른다.

지시문:

```
다음 작업: .scratch/harness/issues/handoff-hook-skips-background-commit.md. 백그라운드로 띄운 git commit 직후의 인계 계기를 끝 알림 뒤에 연다는 문장으로 바꾼다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 4 중 2. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 handoff-trigger-before-background-commit-ends를 티켓 .scratch/harness/issues/handoff-hook-skips-background-commit.md로 쓰고 한다
브랜치: chore/handoff-hook-skips-background-commit
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-14-1239-handoff-hook-skips-background-commit.md(이 일지의 "인계"와 "남은 일"). 나란히 도는 나머지 세 티켓은 .scratch/harness/issues/ 아래 precommit-slow-run-breakdown, tidy-checkouts-protected-name-matrix-test, check-quotes-false-warnings
이어받을 상태: 인계: 셀프 리뷰 직전. 티켓은 쓰였고 시험과 구현과 페이로드 표 사례와 대기열 닫기가 커밋하지 않은 변경으로 워크트리에 있다. 셀프 리뷰(/code-review)부터 한다. 일지 docs/journal/2026-12-14-1239-handoff-hook-skips-background-commit.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-14T03:44:34Z
