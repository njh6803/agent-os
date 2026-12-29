# 2026-12-29 저장소 프로브의 조건 없는 measured=True를 훅이 짚게 한다

이 세션의 처음 제목: `chore/probe-measured-mark-hook`(앱이 지은 `probe-measured-mark-hook 티켓 구현`을 첫 턴에 바꿨다).

## 사용자 프롬프트

> 사용자:
> 대기열 probe-round-marked-measured-unconditionally을 티켓 .scratch/harness/issues/probe-measured-mark-hook.md로 쓰고 한다
>
> 다음 작업: .scratch/harness/issues/probe-measured-mark-hook.md. 저장소 프로브가 조건 없이 measured 표지를 붙이면 훅이 짚게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 2. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: 대기열 probe-round-marked-measured-unconditionally을 티켓 .scratch/harness/issues/probe-measured-mark-hook.md로 쓰고 한다
> 브랜치: chore/probe-measured-mark-hook
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md, .scratch/retro-queue/probe-round-marked-measured-unconditionally.md. 나란히 도는 티켓: .scratch/harness/issues/ 아래 merge-md-split-release-path, adr-history-reread-body, quote-names-probe-round
> 이어받을 상태: 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납". 비용·병합 승인은 아니다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션의 대기열 범위는 견주지 못했다
> 이번 요청 범위: PR과 병합까지

## 결정

- 판정은 글자가 아니라 파이썬 `ast`로 한다. 모양과 넘기는 것은 티켓의 "판정의 꼴"에 있고, 못 보는 것은 `tools/hook_scratch_probe_rule.py`의 독스트링에 있다.
- 알림 표지는 세션·에이전트·파일마다 한 번이다. 다른 계기 훅처럼 세션마다 한 번으로 두면, 거짓 양성인 파일의 알림이 다음 파일의 진짜 자리를 삼킨다.
- `Rounds` 흔적이 없는 프로브는 앞의 `Rounds` 알림만 낸다.

## 고친 것

- 같은 이름을 다시 묶은 안쪽 `with`를 건너뛰는 검사를 처음에 넣었다가 지웠다. 줄 번호를 집합으로 모으고 안쪽 `with`에도 같은 규칙이 걸려 결과가 바뀌지 않는 죽은 코드였다. 그 시험도 지웠다.

## 다른 세션이 전한 사용자 말

"남은 작업량 확인" 세션(`local_ab16ae9c-…`)이 2026-12-29에 전했다. 인용 안의 말은 그 세션이 옮긴 것이고 이 세션이 사용자에게 직접 받은 것은 아니다.

> 사용자(전달): 하던 것만 끝내게 해줘 / 지금 맡은 일은 병합까지 하고, 새 정비 작업은 열지 말라고 전합니다

이 브랜치는 병합까지 마치고, next-session이 하네스 티켓이나 대기열 항목을 다음 일로 고르면 세션을 열지 않고 지시문만 보고에 남긴다. 기능 티켓은 대상이 아니다.

## 셀프 리뷰 (이어받은 세션)

범위: 기준 커밋 `113954bb`, 고친 파일 6개, 커밋 0개, 미추적 2개. 표준 축(sonnet·high)은 Critical 0, Major 1, Minor 6, Nit 4였고, 명세 축은 Critical 0, Major 2, Minor 3, Nit 1이었다. 두 축의 Major 하나는 같은 지적이다.

고친 것:

- (명세 Major) `_probe_text`를 뽑는 정리 뒤 기존 변이 둘의 `old`가 대상에 없었다. 둘을 고쳤고, 모든 `old`가 대상에 한 번씩 있는 것을 `tomllib`으로 세어 확인했다.
- (두 축 Major) 티켓의 "본 줄은 관찰한 값을 `result`에 싣고 앞의 도우미 호출이 실패하면 예외로 끝나는 꼴"이 거짓이었다. 14곳의 앞 줄을 다시 열고, 블록 안에 앞선 호출이 없는 자리(`port_shape_async/run.py` 1058·1171행)가 섞여 있다고 고쳐 적었다.
- 코드 버그 셋: `try`의 `else`를 조건 없는 자리로 보던 것, 클래스 몸통의 `assert`를 세지 않던 것, 루프 `else`의 `continue`를 안쪽 루프 것으로 세던 것. 시험과 변이를 하나씩 더했다.
- 알림 문장의 무시 조건을 도우미 예외에서 "회차 블록 안의 글의 꼴 밖에서 지키는 것"으로 넓혔다.
- 독스트링 "못 보는 것"에 오탐(블록 밖 조건, `sys.exit`, 뒤에서 내리는 `mark(measured=False)`)과 누락(삼킨 `assert`, 파일마다 한 번 표지, `Rounds` 흔적 없는 분할 프로브)을 적고 시험으로 고정했다. 낡은 문장 둘("`mark` 로 표지를 적는지는 보지 못한다", "뒤에 쓴 프로브에는 다시 알리지 않는다")을 좁혔다.
- 늘 참이던 시험 단언(빠지는 갈래가 없는 글을 재던 것)을 고쳤다.
- netns 프로브가 "실패한 회차까지 셌다"는 문장을 "셀 수 있었다"로 고쳤다. 근거(일지 2026-11-11-1532의 458행)는 코드를 읽은 판단이고 실패한 실행을 본 기록이 아니다.
- `docs/agents/issue-tracker.md`의 훅 동작 목록과 `.claude/rules/tools.md`의 모호한 "있으면"을 고쳤다.

남긴 것:

- (표준 Nit) `unguarded_context_for`가 경로 가드를 `rounds_context_for`와 되풀이하고 Edit에서 파일을 두 번 읽는다. 두 판정은 따로 시험하는 함수이고, 두 번 읽는 값은 작아 두었다.

PR 직전 리뷰에 밀 주장(반영으로 새로 쓴 문장):

- "`if`·`match`·`except` 갈래와 `try` 의 `else` 안, 조건식, 앞선 문장에 `return`·`continue`·`break` 로 빠지는 갈래가 있는 자리, 블록에 `assert`·`raise` 가 있는 자리는 넘긴다"
- "이 판정은 회차 블록 안의 글의 꼴만 본다. 다른 것(실패하면 예외를 던지는 도우미, 블록 밖의 조건, 뒤에서 표지를 내리는 `mark` 등)이 재려는 상황이 났는지까지 가른다면 이 알림은 무시한다"
- "14곳은 표지를 감싼 갈래도 블록의 `assert`·`raise`도 없다고 함수가 판정한 줄이고, 줄마다 앞 세 줄을 손으로 열어 봤다"(티켓)

## 첫 세션이 넘긴 상태

첫 세션은 구현과 시험을 쓰고 셀프 리뷰 직전에 인계 계기로 멈췄다. 시험·변이·훅 표는 슬롯 답을 받지 못해 돌리지 못했고, 시험의 빨강은 보지 않았다(아래 변이 실행이 판정을 깨면 시험이 빨개지는지를 본다). 아래 인계 지시문으로 새 세션이 이어받았다.

## 검사

- `uv run pytest -q tests/tools/test_hook_scratch_probe_rule.py`: 85개 통과.
- `uv run python tools/run_hooks.py`: 페이로드 193건 어긋남 0건.
- 카나리아(claude 2.1.325, 기준 커밋 `113954bb` 위의 커밋하지 않은 판): `tools_rule_scratch_probe_hook.toml`과 새 `probes_rule_unguarded_mark.toml`이 각각 4회 통과했다. 대조군은 옛 문장을 답했다.
- `origin/dev`(`2ce9f0f4`)로 fast-forward했다. 겹치는 파일이 없었다. `sibling_overlap.py`는 0으로 끝났고, `tools/hook_payloads.toml`은 PR 822, `docs/agents/issue-tracker.md`는 PR 823과 함께 고치는 파일이라 병합 때 글자 충돌 후보다.
- `tools/mutate.py … --since origin/dev 40`: 변이 17개 가운데 16개가 기대대로였고 31번은 표지가 틀렸다. 고친 뒤 31번만 다시 돌려 기대대로였다. 시험을 더하기만 해서 원문이 그대로인 앞선 변이는 다시 돌리지 않았다.

## 사용자의 추가 말

> 사용자: 병합 후에는 새 세션은 열지마.

병합 뒤의 next-session은 지시문을 보고에 글로만 남긴다. 워크트리와 브랜치 정리는 주 체크아웃 세션의 `tidy-checkouts`에 남는다.

## 인계 지시문

```
다음 작업: .scratch/harness/issues/probe-measured-mark-hook.md. 저장소 프로브가 조건 없이 measured 표지를 붙이면 훅이 짚게 한다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 4 중 2. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 probe-round-marked-measured-unconditionally을 티켓 .scratch/harness/issues/probe-measured-mark-hook.md로 쓰고 한다
브랜치: chore/probe-measured-mark-hook
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-29-1924-probe-measured-mark-hook.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-29-1924-probe-measured-mark-hook.md. 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납". 비용·병합 승인은 아니다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션의 대기열 범위는 견주지 못했다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-29T10:25:02Z

## 커밋과 인계 (커밋 뒤)

- 커밋 `ad8d183a`. pre-commit이 모두 지났다(함께 띄운 검사 684초). 인용 대조가 이 일지의 인용 5건에 경고를 냈는데, "셀프 리뷰" 절이 고치기 전의 문장을 옮긴 것이라 저장소에 남아 있지 않다. 막지 않는 경고라 두었다.
- 조율 세션에 "슬롯 반납"을 보냈다. 아직 push하지 않았고 PR은 없다.
- 컨텍스트가 인계 문턱을 넘어 `커밋 뒤` 경계에서 넘긴다. 넘기기 전 제목은 `chore/probe-measured-mark-hook`이다.

## 인계 지시문 (커밋 뒤)

```
다음 작업: .scratch/harness/issues/probe-measured-mark-hook.md. 저장소 프로브가 조건 없이 measured 표지를 붙이면 훅이 짚게 한다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 4 중 2. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 probe-round-marked-measured-unconditionally을 티켓 .scratch/harness/issues/probe-measured-mark-hook.md로 쓰고 한다
브랜치: chore/probe-measured-mark-hook
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-29-1924-probe-measured-mark-hook.md
이어받을 상태: 인계: 커밋 뒤. 커밋 ad8d183a까지 했고(pre-commit 통과) push와 PR은 아직이다. 남은 것은 PR 직전 리뷰(밀 주장은 일지의 "셀프 리뷰" 절), PR, CI와 봇 회차, 병합. 일지의 커밋하지 않은 덧붙임은 다음 커밋에 싣는다. 사용자가 "병합 후에는 새 세션은 열지마"라고 했다(다음 지시문은 보고에 글로만 남긴다). 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납". 비용·병합 승인은 아니다. docs/journal/2026-12-29-1924-probe-measured-mark-hook.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션의 대기열 범위는 견주지 못했다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-29T14:54:23Z

## 인계를 접음

인계 못함 커밋 뒤: 새 세션 화면의 폴더가 `C:\project\rag-engine` 이었고 환경 메뉴에서 `agent` 항목을 찾지 못해 보내지 않았다.

> 사용자: 여기서 이어 해

남은 화면은 보내지 말아 달라고 알렸고, 이 세션이 PR 직전 리뷰부터 병합까지 잇는다.

## PR 직전 리뷰 (CodeRabbit CLI 0.7.5)

`coderabbit review --agent --committed --base origin/dev` 가 끝까지 돌았다(`Seat: not assigned`, `review_completed`, 파일 13개, 지적 2건). Critical·Major 는 없다.

- 고침 (Minor, 유효): `break` 가 있는 루프의 `else` 안 표지를 조건 없는 표지로 짚는다. 그 `else` 는 `break` 하지 않았을 때만 도는 갈래다. `for`·`while` 둘 다 재현됐다.
- 두기 (오탐 판정): 표지 키의 `casefold()`. 대소문자만 다른 두 프로브가 있어야 알림이 빠지는데 그런 쌍이 저장소에 없고, 같은 파일의 다른 경로 판정도 `casefold` 를 쓴다.

## 리뷰 반영 뒤 검사 (2026-12-30)

- 합치기: `origin/dev` 를 두 번 합쳤다(`d62d5ba9`, 그 뒤 `1a630045`). 둘 다 충돌이 없었다.
- `uv run pytest -q tests/tools/test_hook_scratch_probe_rule.py`: 89개 통과.
- `uv run python tools/run_hooks.py`: 페이로드 196건 어긋남 0건.
- `tools/mutate.py … --since HEAD`: 새 변이 둘과 원문을 고친 하나, 셋 모두 기대대로였다.
- 저장소 프로브에 `unguarded_mark_lines` 를 다시 돌려 403개 중 `Rounds` 흔적 80개, 5개 파일 14곳으로 티켓의 값과 같았다.
