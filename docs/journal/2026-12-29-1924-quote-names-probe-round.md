# 2026-12-29 (19:24) 명세의 "쟀다" 인용에 회차 이름을 들게 한다 (quote-names-probe-round)

세션 제목 `chore/quote-names-probe-round`(인계하며 `(인계함)`을 붙인다). 워크트리 `.claude/worktrees/quote-names-probe-round`, 브랜치 `chore/quote-names-probe-round`(기준 `origin/dev` `113954bb`).

## 사용자 프롬프트

next-session 지시문을 붙여 넣어 연 세션이다.

> 대기열 565를 티켓 .scratch/harness/issues/quote-names-probe-round.md로 쓰고 한다
>
> 다음 작업: .scratch/harness/issues/quote-names-probe-round.md. 명세의 "쟀다" 인용에 실제로 잰 방법이 드러나게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 4. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: 대기열 565를 티켓 .scratch/harness/issues/quote-names-probe-round.md로 쓰고 한다
> 브랜치: chore/quote-names-probe-round
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md, .scratch/retro-queue/0565.md. 나란히 도는 티켓: .scratch/harness/issues/ 아래 merge-md-split-release-path, probe-measured-mark-hook, adr-history-reread-body
> 이어받을 상태: 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납". 비용·병합 승인은 아니다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션의 대기열 범위는 견주지 못했다
> 이번 요청 범위: PR과 병합까지

## 결정

- 대기열 565의 첫째 후보(검사)를 고른다. `tools/check_probe_citations.py`를 새로 만들어 명세(`.scratch/<기능>/spec.md`)의 `(쟀다 …)`·`(실측 …)` 괄호가 프로브 파일이나 폴더와, 거기에 글자 그대로 있는 회차 이름을 드는지 본다. 둘째 후보(프로브 README의 "잰 길" 칸)는 `.claude/rules/probes.md` 지침과 계기 훅 `tools/hook_probe_citing_doc.py`가 있는데도 되풀이돼 고르지 않았다.
- `tools/check_quotes.py`처럼 경고만 하고 막지 않는다. pre-commit 훅 `check-probe-citations`는 명세를 스테이지한 커밋에서만 돈다. CI에는 없다. 헌법(`operations.md`)은 고치지 않았다.
- 거르는 단위는 `check_quotes.py`와 같은 더한 줄이다. 명세는 문단이 한 줄이라 그 줄의 다른 자리를 고치면 옛 인용도 경고한다. 독스트링의 못 보는 것에 적었다.
- 코드 펜스를 비우는 두 줄은 복사하지 않고 `check_quotes.py`에 공개 함수 `blank_fences`를 냈다.
- 인용의 꼴은 `docs/agents/issue-tracker.md` "프로브와 근거" 절에 한 항목으로 적었다. 대기열 565의 상태 줄을 닫힘으로 바꿨다.

## 한 것과 손으로 본 것

- 티켓, 시험(`tests/tools/test_check_probe_citations.py`), 검사, pre-commit 훅, 변이 표(`.scratch/harness/probes/probe_citation_mutations.toml`, 열하나)와 그 README 행(결과는 아직 없음으로 적었다).
- `uv run python tools/check_probe_citations.py --all-lines`: 명세 43개의 인용 194건 가운데 184건이 걸렸다(프로브를 가리키지 않음 143, 회차 이름 없음 39, 프로브에 없음 2). "프로브에 없음" 둘은 손으로 열어 보니 검사가 옳았다. `answer-markdown` 명세의 `s29`는 인용한 `shape.mjs`가 아니라 `shape-cases.mjs`에 있고, `base-agent` 명세는 README 제목을 줄여 적었다. 옛 명세는 고치지 않는다.
- `uv run pyright tools/check_probe_citations.py tools/check_quotes.py tests/tools/test_check_probe_citations.py`: 0건. `uv run ruff check tools tests/tools`와 `ruff format --check`: 긴 줄 하나와 import 순서를 고친 뒤 통과. 둘 다 그 뒤에 시험 파일에 사례 하나(명세의 기능 프로브를 먼저 본다)를 더해 다시 돌리지는 않았다.
- **아직 돌리지 않은 것: pytest(이 검사의 시험과 `test_check_quotes.py`), 변이 표, 커밋.** 시험을 먼저 썼지만 빨강을 실행으로 보지 못했다(모듈이 없던 때 IDE 진단만 봤다).
- 슬롯 요청을 `local_617377f8`에 보냈고 답을 받기 전에 인계한다. 이 세션의 요청은 취소한다고 알린다.

## 남은 일

1. `/code-review origin/dev`(이 세션은 부르기만 하고 인계 계기로 단계를 밟지 않았다).
2. 슬롯을 받아 `uv run pytest -q tests/tools/test_check_probe_citations.py tests/tools/test_check_quotes.py`, 변이 표, 결과로 프로브 README 행 고치기.
3. pre-commit 훅이 명세에 실제로 도는지 보기: `uv run pre-commit run check-probe-citations --files .scratch/step-up-login/spec.md`. 커밋은 명세를 담지 않아 저절로는 돌지 않는다.
4. 티켓의 수용 기준을 체크하고 `done`으로, 커밋, PR, 병합(워크트리 사본의 `next-session/merge.md`).

## 인계

문맥이 약 30만 토큰으로 문턱 20만을 넘은 채 `셀프 리뷰 직전`에 왔다(`hook_handoff`).

open-session을 부른다 2026-12-29T10:25:20Z

## 인계 지시문

```
다음 작업: .scratch/harness/issues/quote-names-probe-round.md. 명세의 "쟀다" 인용에 실제로 잰 방법이 드러나게 한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 565를 티켓 .scratch/harness/issues/quote-names-probe-round.md로 쓰고 한다
브랜치: chore/quote-names-probe-round
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-29-1924-quote-names-probe-round.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지 docs/journal/2026-12-29-1924-quote-names-probe-round.md. 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납". 비용·병합 승인은 아니다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

## 이어받은 세션: 셀프 리뷰와 반영

"남은 작업량 확인" 세션이 사용자의 말을 전했다. 이 일은 병합까지 하고 새 정비 작업은 열지 않는다.

> 사용자: 하던 것만 끝내게 해줘 / 지금 맡은 일은 병합까지 하고, 새 정비 작업은 열지 말라고 전합니다

- 범위: base `113954bb`, 커밋 0, 고친 파일 5, 미추적 5. 표준 축(sonnet·high)과 명세 축.
- 첫 pytest: `2 failed, 116 passed`(손으로 봤다). 구현이 아니라 시험이 틀렸다. 까닭의 전체 문장을 앞부분 상수와 `==`로 견줬다. 다른 사례처럼 `in`으로 고쳤고 기대하는 까닭은 같다.
- 표준 축: Major 1(변이 표의 `expect_output`이 문자열이고 표지가 시험 함수 이름이라 `mutate.py`가 거절), Minor 3, Nit·판단 7.
- 명세 축: Critical 2(위의 시험 둘, 변이 표), Major 1(못 보는 것 가운데 시험 없는 항목), Minor 4, Nit 2.
- 고친 것: 변이 표의 표지를 `FAILED <파일>::<시험>` 목록으로. `probes/` 폴더 자체를 가리킨 인용은 프로브로 치지 않는다. 앞의 `./`를 뗀다. `_read`를 `_text_of`로. 독스트링의 못 보는 것에 거짓 양성과 거짓 음성을 더하고 항목마다 시험. 바뀌지 않은 파일은 전체를 본다는 것을 독스트링과 티켓에 적었다. `issue-tracker.md`의 문장을 경로는 백틱이라고 좁혔다. 프로브 README의 새 행을 옮겼다.
- 남긴 것: `list[tuple[str, Path]]`와 `feature`가 함께 다니는 것(Data Clumps, 한 모듈 안의 짝이라 타입을 더하면 간접층만 는다). `check_quotes._relative`와 닮은 한 줄(비공개 함수).
- 반영 뒤 확인: `mutate.py`로 변이 표를 돌려 `변이 13 모두 기대대로`(기준선 통과 포함). `ruff check tools tests/tools`, `ruff format --check`, `pyright`(고친 두 파일)는 통과(손으로 돌려 봤다).
- 훅: `uv run pre-commit run check-probe-citations --files .scratch/answer-markdown/spec.md`가 `s29` 인용 1건을 경고로 찍고 Passed였다(손으로 봤다).
- PR 직전 리뷰에 밀 주장: "`probes/` 폴더 자체는 치지 않는다", "HEAD 와 다르지 않은 파일과 git 이 읽지 못한 파일은 전체를 본다", "빈 줄 없이 이어진 다음 목록 항목의 프로브와 이름으로 지난다".
