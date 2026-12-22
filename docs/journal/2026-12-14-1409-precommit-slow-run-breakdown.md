# 2026-12-14 (14:09) 커밋 전 검사 한 바퀴가 길어진 까닭 가르기와 web-verify 단계별 시간 측정 (harness precommit-slow-run-breakdown)

브랜치 `chore/precommit-slow-run-breakdown`, 워크트리 `.claude/worktrees/precommit-slow-run-breakdown`. 모델 Sonnet 5.5.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: 대기열 docs-only-commit-precommit-slow-again을 티켓 .scratch/harness/issues/precommit-slow-run-breakdown.md로 쓰고 한다

범위는 "PR과 병합까지"였다. 선행 조건은 `tidy-checkouts`를 먼저 돌려 사람에게 넘길 것만 보고하는 것, `EnterWorktree`로 새 워크트리에 들어가는 것, 병합은 `merge.md`의 "워크트리에서 병합할 때"를 따르는 것이었다. 검사를 건너뛰거나 범위를 좁히는 길은 닫힌 결정(0309)이라 넣지 않는다.

## 한 일

아래 수치는 프로브 `.scratch/harness/probes/precommit_run_breakdown/run_breakdown.py`가 `results/`에 남긴 출력에서 옮겼다. 다만 5번의 파일 안과 파일 사이 시간(847.2초, 588.7초)은 커밋하지 않은 JSON 리포트를 손으로 계산한 값이고, "어림"이라고 적은 것은 재지 않은 추정이다. 근거의 종류는 같은 폴더 `README.md`의 표가 줄마다 적는다.

1. `tidy-checkouts`를 돌렸다. 사람에게 넘긴 것은 둘이다(보고에 적는다).
2. 티켓 `.scratch/harness/issues/precommit-slow-run-breakdown.md`를 쓰고 프로브 `.scratch/harness/probes/precommit_run_breakdown/`를 지었다. 모드는 `idle`, `wait-quiet`, `bench-control`, `web`, `parallel-ab`, `full`이다.
3. 다른 세션이 없는 한 바퀴를 먼저 재려 했으나 그런 때가 없었다. 내가 일하지 않는 60초에도 CPU 평균이 90.8%였고, 조용해지기를 20분 기다려도 CPU 평균이 가장 낮은 30초 구간이 86.7%였다. 그래서 한 바퀴 전체(`tools/run_checks.py`)는 재지 않았다. web 한 가지만 돌려도 남은 메모리가 0.13GB까지 내려갔고, 그 위에 pytest 여덟 프로세스와 pyright 둘을 얹으면 이전에 메모리 부족으로 죽은 회차(대기열 `docs-only-commit-precommit-slow-again` 16·17회차)가 되풀이될 위험이 있어서다.
4. 대신 비슷한 부하에서 옛 커밋(`17e80b325`, ADR 0035가 쟀던 판)과 지금 판을 맞댔다. 두 회차는 38분 떨어진 별개 실행이고 CPU 평균은 둘 다 99.9%로 포화였으며, 느림 배율은 1.09 대 1.32, 남은 메모리 최소는 0.38GB 대 0.13GB라 지금 쪽이 더 나빴다. 옛 판 Vitest는 파일 28개에 199.94초, 지금은 파일 211개에 1333.76초로 6.67배다. 파일은 7.5배, 시험은 10.5배 늘었다. 부하가 더한 몫은 1.3배 안팎(어림)이라 늘어난 시간의 대부분은 검사량 때문일 가능성이 크다(추정. 메모리 경합의 몫은 가르지 못했다).
5. `web-verify` 1697.0초 가운데 `test`가 1389.8초(82%)다. `vitest.config.ts`가 `fileParallelism: false`라 파일이 차례로 돌고, 파일 사이의 빈 시간이 합 588.7초(161곳)다. 이 빈 시간과 파일 안에서 쓴 시간 847.2초는 커밋하지 않은 JSON 리포트를 손으로 계산한 값이라 스크립트가 다시 내지 못한다. 더하면 `Duration`보다 큰데 겹친 파일 쌍 49개 때문이다. 빈 시간을 작업 프로세스 준비로 읽는 것은 어림이다.
6. 줄일 길로 파일 병렬을 골랐다. 같은 시험 429개(`pages` 프로젝트)를 직렬 192.0초와 344.1초, 병렬 85.6초와 69.1초에 번갈아 돌렸다(실패 0. 쌍 사이의 부하는 맞추지 못했다). 반영은 지켜야 할 조건이 있어 이 티켓에 넣지 않고 대기열 항목의 `어디로`에 적었다.
7. 대기열 항목 `docs-only-commit-precommit-slow-again`은 닫지 않았다. `어디로`를 고른 길로 바꾸고 "반영한 몫"을 더했다. 한 바퀴 전체와 pytest 몫을 못 쟀기 때문이다.

## 겪은 일

- 옛 커밋의 워크트리를 끝내 다 지우지 못했다. 다른 세션의 프로세스가 pnpm 저장소의 같은 파일(`esbuild.exe`, `*.node` 여섯 개)을 쓰고 있어서 그 파일만 `Access is denied`로 남았다. 폴더 이름을 `C:\project\old-web-17e80b3.trash`로 바꿨고 git 등록은 걷혔다. 그 프로세스가 끝나면 사람이 지워도 된다.
- 첫 판의 측정 기준은 단계 하나의 부하 표본이 둘 아래이면 측정 아님으로 셌다. 열 초 안팎의 단계 셋이 그렇게 읽혀, 15초 아래의 단계는 표본이 없어도 측정으로 세도록 고쳤다. 시간 값은 바뀌지 않았고 고친 사실은 프로브 README에 적었다.
- README에 적은 `record-check.test.ts`가 시험마다 node를 띄운다는 문장은 코드를 읽어 확인하지 못한 문장이라, 도우미가 `spawnSync(process.execPath, …)`를 쓴다는 것까지로 줄였다.

## 못 쟀거나 못 가른 것

- 다른 세션이 없는 PC의 시간(그런 때가 없었다).
- 한 바퀴 전체와 pytest 몫. `web-verify`를 줄이면 바닥이 pytest(대기열 항목의 회차 기록에서 500~1300초)로 옮겨 간다.
- 메모리 부족과 쪽 교환이 더한 몫.
- 파일 병렬을 전체에 열었을 때의 안정성. 프로브 `parallel-ab`는 `pages` 한 프로젝트만 돌렸다.

## 회고

후보 셋, 판정은 승인 0, 넘김 0, 기각 3이다. 근거는 `.claude/skills/retro/SKILL.md` 4단계의 조건이다.

- 측정 기준을 결과를 본 뒤 바꾼 일(15초 아래 단계를 측정으로 센 것): 기각. 바꾼 사실과 이유를 프로브 README의 "결과를 본 뒤 바꾼 기준"에 적었고, 그 적는 일은 `.claude/rules/probes.md`의 사전 등록·기준 항목이 이미 요구한다. 사건에 비용(잘못된 결론이나 잃은 작업)이 없었다.
- README에 코드를 읽지 않고 적은 문장(시험마다 node를 띄운다는 것)을 다시 읽다 스스로 줄인 일: 기각. `.claude/rules/probes.md`의 둘째 항목(원본을 보지 않고 적은 전제는 어림)과 `tools/hook_probe_conclusion.py` 알림이 이미 잡는 자리이고, 리뷰가 잡은 사건이 아니라 회차로 세지 않는다.
- 워크트리 가드가 하위 폴더로의 `cd`와 `cd /dev/null`을 거부한 일: 기각. `CLAUDE.md` 환경 함정에 이미 있는 내용이고 가드가 그 자리에서 막았다.

대기열 만료(`tools/queue_open_rows.py`)는 만료할 항목이 없었다. 대기열 `docs-only-commit-precommit-slow-again`은 이 세션의 측정 결과로 `어디로`를 고쳤고 회차는 더하지 않았다(새 사건이 아니라 같은 항목의 처방을 고른 것이라서다).

## 셀프 리뷰

범위는 base `c36e0636f`, 변경 파일 2개(추적), 새 파일 12개(미추적), 커밋 0개다. 표준 축과 명세 축을 서브에이전트 둘로 돌렸다. Critical은 없었고, 표준 축이 하드 위반 둘, 명세 축이 Major 둘을 냈다.

**고친 것**

- 프로브 README 표의 "37회차 반영"이 대기열 파일(마지막이 36회차)과 맞지 않았다. 회차는 더하지 않았다는 말로 바꿨다.
- `mode_bench_control`의 표지가 늘 참이었다(`len(values) == 5`). 계산하는 동안 부하 프로세스가 모두 살아 있었는지(`poll() is None`)를 보게 고치고 다시 돌렸다. 값이 0.276·0.316·0.320·0.779초에서 0.303·0.346·0.346·0.928초로 바뀌었고, 티켓·README의 수치와 결과 파일(UTC 이름으로 새로 생겼다)을 바꿨다. 이전 파일은 이름이 이 PC의 시각이라 README 설명과도 어긋나 지웠다.
- `mode_wait_quiet`가 조용하지 않으면 종료 코드 1을 냈다. 조용한지는 관찰 결과라 표본이 있는 구간이 하나라도 있으면 0으로 끝내고 판정 줄(`quiet`)을 파일에 남기게 했다. `mode_idle`의 표지는 표본 3개 이상에서 기대치의 절반 이상으로 올렸다. 두 모드는 고친 뒤 다시 돌리지 않았고(`wait-quiet`는 20분이 걸린다), 기존 결과 파일은 옛 판의 것이다.
- "같은 부하"를 "비슷한 부하"로 고쳤다. 두 회차는 38분 떨어진 별개 실행이고 느림 배율(1.09 대 1.32)과 남은 메모리(0.38GB 대 0.13GB)가 지금 쪽이 더 나빴다. 티켓, README, 대기열 항목, 일지, 프로브 README 표에 모두 적었다.
- 파일 사이의 빈 시간 588.7초와 파일 안의 시간 847.2초가 손으로 계산한 값이고, 더하면 `Duration`보다 큰 것(겹친 49쌍)과 "빈 시간은 `worker`"가 어림이라는 것을 티켓, README, 일지에 적었다.
- 병렬 대 직렬 비교의 쌍 사이 부하가 맞지 않은 것, `wait-quiet`의 표본 없는 구간 둘과 메모리 최댓값 7.67GB, 부하 표본이 절반(138개 대 기대 278개)인 것, "4.3GB"가 손으로 한 번 읽은 값인 것, pytest 상한 1350초를 README와 티켓에 적었다.
- 티켓의 "고르지 않은 길"에 ESLint 캐시와 tsc 증분 빌드를 더했고, 열린 `precommit-cheap-checks-after-slow`의 web 서식 훅이 이 티켓에서 다루지 않은 채 남는다는 것을 관계 절에 적었다.
- 큰 JSON 원본이 실수로 실리지 않게 프로브 폴더에 `.gitignore`를 더했다.

**남긴 것(이유)**

- `mode_web`·`mode_parallel_ab`·`mode_full`이 표본기 시작, 창 요약, 쓰기, 회차 틀을 되풀이하는 것, `window()`의 반환 타입 `dict`, `--label`의 기본값 `now`: 판단 항목이고 일회성 측정 스크립트라 손대지 않았다.
- `kill_tree`가 pid만 보고 끄는 것: 이 프로브가 `Popen`으로 직접 띄워 쥔 자식이고 살아 있는 동안만 끈다. pid 재사용 위험은 낮다고 본다(`.claude/rules/probes.md` 프로세스 끄기 항목의 사례는 끝난 뒤 pid를 다시 쓴 경우였다).
- 시험 파일 수 183개와 Vitest 파일 211개의 차이: 설명하지 못했다고 README에 적었다.
- 티켓의 마지막 수용 기준(검증 명령이 모두 초록): 커밋 직전의 pre-commit 결과로 채운다.

**다시 돌린 명령**: `uv run pyright`(종료 0, 고치기 전), `uv run lint-imports`(9개 계약 모두 유지), `uv run ruff check`와 `uv run ruff format`을 프로브 스크립트에, 프로브 `bench-control`을 다시 돌렸다. 나머지는 커밋의 pre-commit으로 갈음한다.

## 커밋 한 바퀴

이 브랜치의 커밋 `59ecc269b`를 만들 때 pre-commit의 `parallel-checks`가 한 바퀴를 돌았다(손으로 봤다: 그 커밋 명령의 출력). 전체가 1462.25초이고 `pytest`가 1458.0초, `web-verify`가 1209.6초, `run-hooks`가 185.1초, `pyright` 둘이 약 79초였다. 이 PC는 그때도 나란히 도는 세션이 쓰고 있었다. 그러니 이 PC의 커밋 한 바퀴에서는 `web-verify`가 아니라 `pytest`가 더 길었다. 위 측정이 못 쟀다고 적은 pytest 몫과 한 바퀴 전체의 한 점이 이것이다(한 점이라 흔들림 폭은 모른다). `web-verify`만 줄이면 이 한 점에서는 한 바퀴가 `pytest`의 1458.0초 아래로 내려가지 않는다. 그러니 파일 병렬을 반영한 뒤에는 `pytest` 몫을 따로 재야 한다.

## 둘째 커밋과 PR 직전 리뷰

인계로 이어받은 세션이 커밋하지 않은 수정을 커밋 `d46ea8b44`로 올렸다. pre-commit이 세 번 만에 통과했다(손으로 봤다: 각 시도의 `git commit` 출력).

- 첫 시도: pytest가 3건 실패했다(`tests/tools/test_probe_kit.py`의 배출 시험, `tests/tools/test_rerun_runner.py`의 시험 둘. 1595.87초). 셋 다 시간에 기댄 시험이고 단독으로 돌리니 통과했다(31초).
- 둘째 시도: 다른 시험 1건(`tests/test_backup_schedule_watcher.py`의 예약 하나가 다른 예약을 막지 않는다는 시험)이 `wait_for` 제한 시간 초과로 실패했다(1175.8초). 단독으로는 통과했으나 157.8초가 걸렸고 그때 CPU는 96%였다.
- 셋째 시도: 모두 통과(pytest 865.0초, web-verify 822.5초).

세 시도는 같은 시험이 두 번 이어 실패한 것이 아니라서 추측 수정을 멈추는 조건(작업 규약 6)에 닿지 않았다. 부하로 흔들렸다는 것은 단독 통과와 CPU 포화로 보는 어림이고, 부하를 맞춰 재현하지는 않았다. 시험은 고치지 않았다. 이 흔들림은 이 티켓이 다루는 "한 바퀴가 길고 PC가 포화"인 상황의 한 모습이라, 파일 병렬을 여는 후속 티켓이 한 바퀴의 안정성도 함께 본다.

PR 직전 리뷰는 `coderabbit-review` 서브에이전트로 돌렸다(CLI가 끝까지 돌았고 파일 15개를 봤다). 지적은 둘이었다.

- Minor(고쳤다): "늘어난 시간의 대부분은 검사량이 늘어서다"가 확정 문장인데, 메모리 경합의 몫을 못 가렸다고 같은 문서가 적는다. 프로브 README, 티켓, 대기열 항목, 이 일지의 같은 문장을 "가능성이 크다(추정)"으로 낮췄다.
- Nit(남겼다): `run_breakdown.py`의 제한 시간 초과와 리포트 파싱 실패 처리. 서브에이전트도 대부분 이미 하는 일이라고 판정했다(`code != 0`이면 측정 아님, `Rounds.round`가 예외를 삼켜 그 회차만 측정 아님으로 센다). 남는 흠은 잘린 JSON 리포트를 못 풀면 그 회차의 행이 결과 파일에 안 남는 것과 리포트를 두 번 읽는 것뿐이고 결론에는 영향이 없다. 일회성 측정 스크립트라 손대지 않았다.

## 인계

컨텍스트가 문턱을 넘은 채 `커밋 뒤` 경계에 와서 새 세션에 넘긴다(`handoff.md`). 커밋 `59ecc269b`까지 했고 푸시와 PR은 없다. 커밋하지 않은 수정은 인용 경고 둘을 푼 것(프로브 README, 이 일지), 위 "커밋 한 바퀴" 절, 대기열 항목의 한 문장이다. 셀프 리뷰는 끝났고 PR 직전 리뷰(`coderabbit-review` 또는 `bug-perf-review`와 `/security-review`)와 푸시, PR, 병합이 남았다.

open-session을 부른다 2026-12-14T05:53Z

## 인계 2 (PR 연 뒤)

이어받은 세션이 한 일은 아래와 같다. 사용자가 붙여 넣은 지시문의 요지는 "커밋하지 않은 수정을 커밋하고 PR 직전 리뷰, 푸시, PR, 병합까지 마친다"였다(범위는 PR과 병합까지).

> 사용자: chore/precommit-slow-run-breakdown 를 이어서, 커밋하지 않은 수정을 커밋하고 PR 직전 리뷰, 푸시, PR, 병합까지 마친다.

- 커밋하지 않은 수정을 커밋 `d46ea8b44`로 올렸다. 위 "둘째 커밋과 PR 직전 리뷰"에 시도 셋의 경위를 적었다.
- PR 직전 `coderabbit-review`를 돌렸고 Minor 1건을 고쳐 커밋 `34959e2dc`로 올렸다(위 같은 절).
- 푸시가 `origin/dev`보다 1커밋 뒤처졌다는 훅에 막혀 `origin/dev`를 합쳤다. 대기열 항목 `docs-only-commit-precommit-slow-again`이 양쪽에서 고쳐져 충돌이 났다. `어디로` 줄은 이 브랜치 것(Vitest 파일 병렬)을, `승인` 줄은 `origin/dev`가 더한 37회차를 남겼다. 합치기 커밋은 `169c6a4ef`다. 이 커밋의 pre-commit도 통과했다.
- 푸시했고 PR을 열었다. 번호 716, `headRefOid` `169c6a4efe678f0d6d114346d89cd868dd26dbf8`, base `dev`다.
- PR #715와 이 PR이 같은 파일 `.scratch/harness/probes/README.md`를 고친다(`sibling_overlap` 출력). 나중에 병합하는 쪽에서 글자 충돌이 날 수 있다.
- 남은 일: 봇 회차(`merge.md` 2, 첫 `@coderabbitai review` 코멘트부터), 병합, 병합 뒤 후속 카드(일지 "다음" 절의 조건으로 새 harness 티켓을 `start_session` 카드로 낸다).

open-session을 부른다 2026-12-14T07:55Z

인계 못함 PR 연 뒤: `open_session.ps1 send`가 `fired=`까지 간 뒤 30초 안에 새 세션 화면(`page=`)을 찾지 못해 멈췄다(`idle=4235206s`, 이 PC에 오랫동안 입력이 없었다). 같은 파일로 다시 돌리지 않았고 이 세션이 `merge.md` 2(봇 회차)부터 잇는다. 제목은 브랜치 이름으로 되돌렸다.

## 봇 회차와 병합 (인계 3)

앞 세션이 새 세션을 열지 못해(위 "인계 못함") 사용자가 붙여 넣은 지시문으로 새 세션을 직접 열었다. 요지는 "PR 716의 봇 회차(`merge.md` 2)와 병합, 병합 뒤 후속 카드까지 마친다"였다(범위는 PR과 병합까지).

> 사용자: chore/precommit-slow-run-breakdown 를 이어서, 푸시한 PR 716의 봇 회차(merge.md 2)와 병합, 병합 뒤 후속 카드까지 마친다.

- `tidy-checkouts`를 돌았다. 주 체크아웃을 `origin/dev`(`787fdd9f2`)로 당겼고, 병합된 워크트리 둘(`14-standalone-backup-restore-roundtrip`, `17-bundle-self-link-recursion`)과 `tidy-checkouts-protected-name-matrix-test`, 임시 로컬 브랜치 둘을 지웠다. 쉬는 세션이 쥔 프로세스는 `end-holders`로 끝냈다. 사람에게 넘길 것은 없었다(손으로 봤다: `tools/tidy_checkouts.py`의 `judge`와 `remove`, `end-holders` 출력).
- claude-review의 첫 회차(2026-12-14T07:54Z, 머리 `169c6a4ef`)는 지적 없음이다. 경계와 느낌표 둘 다 맞다고 적었다(손으로 봤다: `gh pr view 716 --json comments`).
- CodeRabbit은 07:56Z에 "Review limit reached"(다음 무료 리뷰까지 47분)로 리뷰 없이 끝났다(같은 명령으로 손으로 봤다). 앞 세션이 07:56Z에 `@coderabbitai review`를 남겼다. 한도에 걸린 푸시는 회차로 세지 않는다(`merge.md` 2). 이 PR의 보안·버그 축은 PR 직전의 `coderabbit-review` 결과(위 "둘째 커밋과 PR 직전 리뷰")가 대체다.
- 이 일지만 담은 마무리 커밋을 푸시하고 검사가 모두 초록인지 본 뒤 병합한다. 그 푸시로 도는 claude-review는 둘째 회차라 Critical·Major만 고친다.

## 다음

파일 병렬을 실제로 연다(새 harness 티켓으로 쓴다). 고칠 파일은 `web/vitest.config.ts`와 `web/package.json`이다. 지킬 것:

- `web/` 아래에 임시 트리를 쓰거나 `web/`를 훑는 시험(`eslint.config.test.ts`, `tools/judge-trees.test.ts`, `tools/check-tsconfig.test.ts`)은 직렬로 남긴다.
- 서버를 띄우거나 같은 임시 파일을 쓰는 시험(`apps/widget/tools/start.spawn.test.ts`, `apps/portal/tools/start.spawn.test.ts` 등)이 부딪히지 않는지 전체를 여러 번 돌려 본다.
- `maxWorkers`로 상한을 둔다. 병렬 회차에서 남은 메모리가 0.30~0.38GB까지 내려갔다.
- 검사를 건너뛰거나 범위를 좁히지 않는다. 같은 시험을 같은 수만큼 돈다.
- 끝난 뒤 한 바퀴 전체와 pytest 몫을 잰다(`run_breakdown.py full`).
