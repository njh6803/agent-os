# CI visual 잡의 시간 제한을 30분으로 올린다

티켓 `.scratch/harness/issues/ci-visual-job-timeout-30.md`, 브랜치 `chore/ci-visual-job-timeout-30`.

answer-streaming 03(PR #910)을 병합한 세션이 이어서 했다. 그 세션의 마지막 보고에서 CI 사진 비교의 시간 제한을 올리는 PR을 만들지 물었다.

> 사용자: 시간 제한 올리기

## 한 일

- `visual` 잡의 `timeout-minutes`를 20에서 30으로 올렸다. 값은 에이전트가 골랐다. 성공한 실행 40개의 최대가 20.0분이고(`ci_job_durations.py 40`, 프로브 README 행), `python` 잡이 15분에 닿았을 때 10분만 올린 것(harness 티켓 `ci-python-job-timeout-25`)을 따랐다. 30분이면 충분하다는 것은 어림이다.
- `ci.yml` 머리 주석과 프로브 README 행을 같은 측정으로 고치고, 대기열 `ci-visual-job-timeout-margin`을 닫았다.

## 남긴 것

- `python` 잡(최대 19.3분, 제한 25분)과 `web` 잡(최대 10.2분, 제한 15분)도 여유가 6분이 안 된다. 이번에는 고치지 않았다.

## 셀프 리뷰

고정점 `ee1a736c`, 스테이지된 파일 5개.

- 고친 것: 명세 축 Major 1(머리 주석이 `e2e-standalone`을 재지 못했다고 적었으나 `main` 실행에 시험이 든 기록이 있었다. `ci_job_durations.py 10 main`으로 재서 고쳤다), 두 축이 함께 낸 Minor 1(프로브 README의 근거로 드는 곳에 `visual` 잡 주석이 없었다), Nit 셋(겹친 문장, 요청에 없던 앞날의 방침 문장, 일지의 `web` 여유).
- 남긴 것: 프로브의 잡 목록에 `e2e-widget` 등이 없는 틈(이번 변경 전부터 있었다). 티켓의 검증 항목 체크는 이 커밋의 pre-commit이 통과해야 참이 된다.
- 다시 돌린 명령: `ruff check`, `ruff format --check` 통과. 나머지는 커밋 `971fbe99`의 pre-commit으로 갈음했고 모두 통과했다(`pytest` 1464초, `web-verify` 680초).

## PR 직전 리뷰

`coderabbit review --agent --include-untracked --base origin/dev`(CLI 0.7.5, `Seat: not assigned`)가 `review_completed`로 끝났고 지적 0건이다. 서브에이전트가 GitHub 실행 기록과 직접 대 본 Minor 셋은 손으로 본 것이다.

- 반영: `e2e-standalone`의 5개가 main 푸시 실행뿐이라는 것, 프로브가 재지 않는 잡의 이름을 프로브 README에 적었다.
- 남긴 것: `ci.yml` 머리 주석의 "main 으로 가는 실행에서만 시험하므로 브랜치 main 을 주어 따로 쟀고"는 고치지 않았다. 주석 한 줄을 고치면 25분쯤 걸리는 pre-commit 전체를 다시 돌려야 한다. 서브에이전트가 빠진 출시 PR 실행 6개를 손으로 재 보니 3.9~5.5분이라 결론은 같았다.
- 남긴 것: `e2e-portal`(최대 6.3분, 제한 15분, 서브에이전트가 손으로 잰 값)도 네 배에 못 미친다. `e2e-standalone`의 30분은 줄일 조건이 찼을 수 있다. 둘 다 이 PR의 범위 밖이다.

## 회고

후보 2건, 승인 2(둘 다 회차로 센다), 기각 0, 넘김 0이다. `tools/queue_open_rows.py`가 만료할 항목이 없다고 냈다.

- 승인(열린 항목이 이미 처방한 사건): 커밋을 백그라운드로 띄우며 `timeout`을 10분으로 줬고 직후 멈춰 다시 띄웠다. 대기열 `commit-cut-by-shorter-background-timeout`의 5회차다. 계기 훅을 더하는 일은 그 항목대로 chore 차례에 둔다.
- 승인(열린 항목의 결함이 다시 남): 5회차라 돌린 `tools/hook_report.py`가 "뺄 후보" 19개를 냈고, 그 안의 `hook_probe_conclusion.py`는 이 세션에서 알림을 냈다. 대기열 `hook-report-misses-numbered-command`의 4회차다. 그 항목이 이 목록을 훅을 빼는 근거로 쓰지 말라고 해서, 훅 제거는 넘기지 않았다.

## 다음

PR을 열고 CI가 통과하면 dev에 병합한다. 다음 작업은 새로 정하지 않는다. answer-streaming 04와 09는 앞 세션이 새 세션 둘로 열었다.
