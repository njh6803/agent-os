# 일지: 일시정지 자리 변이 표의 썩은 원문 8개를 지금 코드에 맞추기

티켓은 `.scratch/harness/issues/pause-index-mutation-table.md`다. 지시문 없이 연 클라우드 세션이고, 브랜치는 저장소 규약대로 `chore/pause-index-mutation-table`이다.

## 사용자 프롬프트 원문

> 저장소 njh6803/agent-os 의 `.scratch/web-admin/probes/pause_index_mutations.toml` 은 변이 11개 가운데 8개의 원문(`old`)이 커밋 `07410d6` 에도 이미 없었다(원문을 `git show 07410d6:<파일>` 과 대 본 결과). `tools/mutate.py` 로 돌리면 적용되지 않는다.
>
> 할 일: 각 변이의 원문을 지금 코드에 맞추거나, 겨눌 자리가 없어진 변이는 까닭을 머리 주석에 적고 뺀다. 고친 표를 `uv run python tools/mutate.py .scratch/web-admin/probes/pause_index_mutations.toml` 로 돌려 모두 기대대로인지 확인한다. 선례는 대기열 항목 `.scratch/retro-queue/0437.md` 이다. 저장소 규칙(`CLAUDE.md`, `docs/agents/issue-tracker.md`)의 harness 티켓과 브랜치 규약을 따른다.

푸시와 보고를 받은 뒤의 둘째 요청이다.

> dev로 PR 열기

PR을 열고 병합할지 물은 뒤의 셋째 요청이다.

> PR 922 병합

## 한 것

- 고치기 전에 `--check`를 돌려 원문 8개가 0번인 것을 봤다(1~8번. CLI를 겨눈 9~11번은 맞았다).
- 겨눌 자리가 없어진 변이는 없어 하나도 빼지 않았다. core의 다섯은 `core/run.py`의 `_read_paused`와 `resume()`으로, 채널의 셋은 `channel/http/bodies.py`로 옮겼다.
- 3번은 옛 표가 "실행이 없음" 판정 바로 뒤에 자리 판정을 끼웠다. 그 판정이 `_own_link` 안으로 들어가 자리(`pause_index`)를 받지 않으므로, `_read_paused`에서 `_own_link`를 부르기 앞에 끼웠다.
- pre-commit의 `check-mutations`(`tools/mutate.py --staged`)가 새로 고친 변이에 표지(`expect_output`)를 요구해 1~8번에 더했다. 표지는 스크래치 사본에 없는 문구를 넣어 돌린 실패 출력에서 골랐다. 11개 모두 그 출력에서 의도한 까닭으로 빨갰다.
- 7번의 주석과 프로브 README에 있던, pytest가 매개변수 id를 이스케이프해 `-k`로 고를 수 없다는 설명은 지금 설정(`pyproject.toml`의 `disable_test_id_escaping_and_forfeit_all_rights_to_community_support`)과 어긋나 고쳤다.
- `uv run python tools/mutate.py .scratch/web-admin/probes/pause_index_mutations.toml`: 변이 11 모두 기대대로(셀프 리뷰 앞. 리뷰 뒤에 8번의 표지를 고쳐 커밋 뒤에 다시 돌린다).

## 커밋 전 셀프 리뷰 (`/code-review`)

고정점은 `origin/dev`의 `c065883`이고, 본 범위는 고친 파일 2개와 미추적 티켓 1개다(커밋 0개). 두 축 모두 Critical·Major는 없었다. 명세 축은 스크래치 사본에 1~8번을 넣어 모두 빨갛고 표지가 나오는 것을 봤다(3번은 형식 1 시험과 손상 시험 둘, 6번은 사례 여섯, 7번은 음수 사례 둘, 8번은 승인 사례).

- 고친 것: 티켓과 일지가 `check-mutations`를 "커밋 검사"로 잘못 적었다(두 축, Minor). 프로브 README의 날짜가 무엇에 걸리는지 모호했다(표준 축, Nit). 8번 표지에 시험 함수 이름이 들었다(표준 축, Nit).
- 남긴 것: 3번 변이는 `-x`로 첫 실패(형식 1 시험)에서 멈춰 손상 시험의 빨강은 표를 돌리는 실행이 보지 않는다(표준 축과 명세 축, Nit. 옛 표부터 같은 성질이다). 티켓의 "검증 명령이 모두 초록이다"를 pre-commit 앞에 체크했다(명세 축, Nit. pre-commit이 빨가면 커밋이 서지 않는다).
- 다시 돌린 것: `uv run python tools/mutate.py --check <표> 1 2 3 4 5 6 7 8`이 통과했다. 검증 명령 다섯은 커밋의 pre-commit에 맡기고 결과는 커밋 뒤에 적는다.

## 커밋

첫 커밋 시도는 web-verify에서 막혔다. `web/apps/admin/components/molecules/ConnectionLine.stories.tsx`를 돌리던 중 브라우저 연결이 끊겼고(`VITEST_BROWSER_CONNECTION_CLOSED`), 시험 파일 340개 가운데 320개가 통과로 찍혔다. 같은 검사에서 pytest와 pyright는 통과했다. 이 변경은 `web/`을 건드리지 않아 코드를 고치지 않고 다시 커밋한다.

둘째 시도(`6b6c054`)는 pytest, web-verify, pyright, 경계, `check-mutations`를 모두 통과했다. 그 커밋에서 `uv run python tools/mutate.py .scratch/web-admin/probes/pause_index_mutations.toml`을 다시 돌려 변이 11 모두 기대대로였다(기준선 초록).

커밋 뒤 인계 계기가 왔다. 이 요청의 범위는 PR 없이 커밋과 확인, 푸시에서 끝나므로 새 세션에 넘기지 않았다(`handoff.md` 1의 둘째).

푸시는 `origin/dev`가 한 커밋(`c535c06`) 앞섰다는 훅에 막혀, dev를 충돌 없이 합쳤다. 합친 뒤의 `tools/run_checks.py`는 web-verify가 같은 브라우저 연결 끊김(`DeleteScheduleDialog.stories.tsx`)으로 실패하고 나머지는 통과했다. `pnpm -C web verify`를 다시 돌리자 시험 파일 342개가 모두 통과했다. `ruff check`와 `ruff format --check`, `tools/sibling_overlap.py`도 통과했다.

## PR 직전 리뷰

이 컨테이너에는 CodeRabbit CLI가 없어(`command -v coderabbit`이 찾지 못한다) 대체 둘을 돌렸다(`docs/constitution/operations.md` 리뷰 파이프라인 2).

- `/security-review`: HIGH·MEDIUM 취약점 없음. 바뀐 것은 마크다운과 시험 때만 쓰는 변이 표다. 지적이 없어 오탐을 거르는 서브태스크는 띄우지 않았다.
- `bug-perf-review`: Critical 0, Major 0, Minor 2(유효 2, 오탐 3, 보류 0). 에이전트가 사본에서 변이 11개를 돌려 모두 기대대로 빨강이고 옛 표와 같은 것을 잰다고 확인했다.
  - 고친 것: 티켓 수용 기준의 `--check` 명령에 표 경로가 빠져 그대로 치면 실패했다. 8번 표지의 회차 파일에, 함수 이름의 끝 조각도 잡아야 한다는 말을 더했다(열린 항목의 처방을 글자대로 만들면 이번 표지를 지나친다).
  - 남긴 것: 없음.

PR 직전의 이 커밋에서 인계 계기가 다시 왔다. 새 세션에 넘기지 않고 이 세션에서 PR을 연다. 이 요청의 범위는 PR을 여는 데서 끝나고, PR을 만들라는 사용자의 말은 이 세션이 받은 것이라 넘겨받은 세션에게는 승인이 아니다(`handoff.md` "클라우드 세션이 인계할 때" 3).

## PR과 병합

[njh6803/agent-os#922](https://github.com/njh6803/agent-os/pull/922)를 `dev`로 열고 `@coderabbitai review`를 남겼다.

- 첫 회차: claude-review는 초록이고 지적이 없었다. CodeRabbit은 리뷰 한도(`Review limit reached`)에 걸려 리뷰가 없었다.
- 로컬 모델 시험: 병합 조건 범위의 경로가 없어 건너뛴다.
- 사용자가 병합을 말해, 검사가 초록이면 squash로 병합한다.
- 주 체크아웃 미갱신: 루트는 `claude/keen-bohr-ynt49n`

## 회고

후보 6개: 승인 2, 기각 4, 넘김 0.

1. **승인(회차로 세는 것).** 8번 표지 하나를 매개변수 ID가 붙은 시험 이름(`짐작하지_않는다[승인]`)으로 골랐고 `--check`가 지나갔다. 열린 `mutation-marker-parametrized-id-passes-echo-check`가 이미 처방한 사건이라 회차 파일로 더했다(7회차). 이 세션에서 반영하지 않는다. 그 처방은 `tools/mutate.py`와 시험을 고치는 일이라 이 티켓의 범위 밖이고, 항목은 이미 chore 배치 조건(회차 5 이상)에 든다.
2. **기각.** 티켓과 일지에 검사 이름을 틀리게 적었다. 리뷰의 주장 검증 목록이 보는 것이고 리뷰가 잡았다. 자유 글의 이름이라 검사로 옮길 수 없고 새 판단 기준도 아니다.
3. **기각.** 이 표의 원문 8개가 썩은 채 남아 있었다. 새 사건이 아니라 `0437`이 2026-10-22에 이 8건을 이미 셌다. 썩음을 알리는 검사를 넓히는 것은 "옛 프로브의 원문은 코드가 바뀌면 썩어도 된다"는 판정(`0073` 본문)을 뒤집는 일이라 후보로 내지 않는다. 이 티켓은 `0437`의 처방 가운데 표 하나만 했으므로 그 항목의 상태는 바꾸지 않는다.
4. **기각.** 판정 명령(`tools/sibling_overlap.py`)을 파이프로 쳤다. 있는 훅이 그 자리에서 알렸다.
5. **기각.** 긴 heredoc, `.env`를 빼지 않은 저장소 grep, `.env`가 든 복합 명령을 쳤다. 있는 훅과 권한 검사가 막았고, 막힌 것을 다른 길로 다시 하지 않았다.

6. **승인(회차로 세는 것).** 첫 커밋 시도가 스토리 시험의 브라우저 연결 끊김으로 막혔다. 열린 `storybook-browser-connection-drops-precommit`에 회차 파일로 더했다(9회차). dev를 합친 뒤의 검사에서 한 번 더 나서 같은 파일에 줄을 더했다(10회차). 이 세션에서 반영하지 않는다. 그 처방은 원인을 진단해 `web/vitest.config.ts`나 `tools/run_checks.py`를 고치는 일이라 이 티켓의 범위 밖이다.

만료할 항목은 작업 트리와 `origin/dev` 두 목록 모두 없었다.

## 다음

- PR 922를 병합하면 이 티켓에 남은 일은 없다.
- 회차가 5 이상인 열린 항목 `mutation-marker-parametrized-id-passes-echo-check`와 `storybook-browser-connection-drops-precommit`은 다음 chore에서 고를 수 있다.
