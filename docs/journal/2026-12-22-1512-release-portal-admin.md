# 2026-12-22 portal-admin 출시 (dev → main)

## 출시 PR

- 지시문: `next-session`의 `merge.md` "출시 PR" 절을 따른다. 앞 일지는 `2026-12-22-0519-end-to-end-browser-test.md`다.
- 전제 1: main CI `--event push`가 `success`이고 `headSha`가 `origin/main`(`c1b53a80825647feb51c7e65e2c6bc0eaaca6b65`)과 같다(`gh run list --branch main --workflow ci.yml --event push --limit 1`의 출력). https://github.com/njh6803/agent-os/actions/runs/48733100635
- 전제 2: `git merge-base --is-ancestor origin/main origin/dev`가 0이다(종료 코드를 손으로 봤다).
- PR: 746, `headRefOid` `179a8ac276d74c732791735da7c3b490b77422ce`(`gh pr view 746`의 출력).

## 검사 실패 (첫 실행)

- `python`과 `verify`가 빨갰고 나머지는 `SUCCESS`, `claude-review`와 `CodeRabbit`은 `SKIPPED`다(`tools/wait_ci.py`의 출력). dev 푸시 실행의 `llm` 한 줄도 `skipping`이다(`gh pr checks 746`의 출력). 실행 https://github.com/njh6803/agent-os/actions/runs/50988040192
- 실패한 시험은 `tests/tools/test_rerun_runner.py::test_다른_판의_확인을_쥐고_돌던_동안에도_첫_인계에서_멈춘다` 하나다(1 실패, 10071 통과. `gh api repos/njh6803/agent-os/actions/jobs/157411653588/logs`의 출력).
- 같은 커밋 `179a8ac2`의 dev 푸시 실행(50924666607)은 `python`이 통과였다(`gh pr checks 746`의 출력).
- 그 시험은 한 회차를 5초 붙잡아 순서를 만드는 시간 시험이라(소스를 읽었다) 러너의 부하 때문에 흔들린 것으로 본다(어림). 같은 파일의 다른 시험이 부하 아래에서 흔들린 기록이 있다(일지 `2026-10-26-14-env-read-option-records.md`를 검색 결과로 읽었다).
- `merge.md` "출시 PR"대로 병합하지 않고 사용자에게 넘겼다.

## 재실행과 병합

- 사용자: "다시 돌려 주세요". `gh run rerun 50988040192 --failed` 뒤 `python` 잡이 22분 28초 만에 통과했고, 검사는 `claude-review`·`CodeRabbit`(SKIPPED)과 dev 푸시 실행의 `llm`(`skipping`)을 빼고 모두 `SUCCESS`였다(`tools/wait_ci.py` 출력, 종료 4).
- `gh pr merge 746 --merge --match-head-commit 179a8ac2…`로 병합했다. 병합 커밋 `6cfcd21e`. 원격 dev는 남았다(`git ls-remote` 종료 0).

판 내기: 병합 커밋 6cfcd21e6c2c93ee1a048e1fc1f4b9d9cfcc3a15, 실행 51000914993, 결과: 판을 냈다. `v0.1.0-rc.9` https://github.com/njh6803/agent-os/releases/tag/v0.1.0-rc.9 (실행 https://github.com/njh6803/agent-os/actions/runs/51000914993 은 `success`, `build`·`publish` 잡 `success`. `gh run view`·`git tag --points-at`·`gh release view`의 출력)

## main을 dev에 합치기

- PR 747(머리 main, base dev)을 열고 검사가 CodeRabbit(SKIPPED)을 빼고 모두 `SUCCESS`인 것(`tools/wait_ci.py` 출력. `gh pr checks 747`에는 PR 실행의 `llm` 한 줄이 `skipping`으로도 있다)을 본 뒤 `--merge`로 병합했다.
- 병합 뒤 `git merge-base --is-ancestor origin/main origin/dev`가 0이고, `origin/dev`는 `04b144b4`, `origin/main`은 `6cfcd21e`다(명령 출력을 손으로 봤다).

출시: PR 746, main 6cfcd21e6c2c93ee1a048e1fc1f4b9d9cfcc3a15, 판: v0.1.0-rc.9

## 막힌 것

- 주 체크아웃의 dev 당기기(`git merge --ff-only --no-overwrite-ignore origin/dev`)를 auto mode의 자동 검사가 `Destructive or Unwanted Actions`로 막았다(도구의 거절 문구). 다른 방법으로 당기지 않았다. 막혔을 때 루트는 `48ce5843`, `origin/dev`는 `179a8ac2`였다(`git rev-list --count`가 뒤처짐 2를 냈다). 그 뒤 PR 747 병합으로 `origin/dev`는 더 앞으로 갔다.

- 이 기록을 담은 커밋의 첫 시도가 pre-commit의 pytest에서 막혔다(`1 failed, 10071 passed`, 1148.19초). 실패는 `tests/tools/test_probe_kit.py::test_배출은_줄이_계속_와도_제한_시간에_끝난다` 하나이고, 0.5초 안에 자식의 출력이 와야 하는 시간 시험이라 부하 때문으로 본다(어림). 그 파일만 따로 돌리니 `15 passed`였다. 커밋 훅을 건너뛰지 않고 다시 쳤다. 이 PC의 무거운 실행은 중재 세션에 차례를 받아 돌렸다.

## 기록 올리기

> 사용자: 올려 주세요

- 이 일지를 `origin/dev`(`04b144b4`)에서 딴 워크트리의 `docs/release-portal-admin-rc9` 브랜치로 올린다. 루트의 브랜치는 옮기지 않았다.

## 셀프 리뷰

`/code-review`의 두 축을 `04b144b4` 기준의 미추적 파일 둘에 돌렸다. Critical·Major는 없다.

- 고친 것: `판 내기:` 줄에 실행 주소, "거부됐을 때의 길이 없다"를 "칠 명령을 사람에게 넘기는 갈래가 없다"로 좁힘(일지와 대기열), `llm`의 `skipping` 줄 셋, 첫 실행 수치의 근거 명령(재실행 뒤의 `gh run view`는 뒤 시도를 낸다), 시간 시험을 306의 종류로 단정한 말, 지시문을 내지 않은 까닭, `주 체크아웃 미갱신` 줄.
- 남긴 것: 없다.
- 다시 돌린 명령: 커밋의 pre-commit으로 갈음하고 결과는 PR 본문에 적는다.

PR 직전 리뷰: `coderabbit-review`의 CLI가 `review_completed`·지적 0건이었다(`origin/dev` 기준, 스테이지한 새 파일 둘. `Seat: not assigned`, `Plan: Free`, CLI 0.7.5. 서브에이전트 보고). 리뷰는 위 고친 것을 반영한 뒤의 판을 봤다.

## 회고

후보 여섯: 승인 2(그 가운데 하나는 회차만 더함), 기각 2, 일지에만 2. 넘김은 없다. 뒤의 둘은 커밋 첫 시도에서 났다.

| 후보 | 판정 | 근거가 된 조건 |
|---|---|---|
| auto mode가 주 체크아웃 당기기를 거부했고 `tidy-checkouts`에는 그때 칠 명령을 사람에게 넘기는 갈래가 없다 | 승인 | 사건(위 "막힌 것"), 층(자동 검사로 잡을 수 없어 지침), 되돌림(PR 하나) |
| 출시 PR에서 시간 시험 `test_다른_판의_확인을_쥐고_돌던_동안에도_첫_인계에서_멈춘다`가 한 번 빨갰다 | 일지에만 | 대기열 306이 받아들여 닫은 종류의 새 사례로 본다(어림. 홀로 돌려 보지는 않았고 CI 재실행 통과만 있다. retro 5단계) |
| `git show origin/dev:.scratch/plan.md`가 MSYS 경로 변환으로 실패했다 | 기각 | 이미 있는 훅(`tools/hook_bash_msys_pathconv.py`)이 그 호출에서 알렸다(대화 기록에서 훅 문구를 확인했다) |
| `git fetch`가 120초를 넘겨 백그라운드로 넘어갔다. 자동 gc 때문으로 본다(어림) | 기각 | 원인이 어림이고 PR 하나로 되돌릴 수 있는 고침이 없다 |
| 커밋 첫 시도가 시간 시험 `test_배출은_줄이_계속_와도_제한_시간에_끝난다` 하나로 막혔다 | 일지에만 | 위 `test_rerun_runner` 행과 같은 조건(306의 종류로 본다, 어림) |
| 문서만 바꾼 커밋의 pre-commit 한 바퀴가 1,000초를 넘었다(pytest 1158.5초) | 승인(회차) | 열린 항목이 이미 처방한 사건이라 회차를 더한다(retro 4단계) |

- 승인한 것은 지금 반영하지 않는다. `tidy-checkouts`의 갈래는 더하는 문장이라 다섯 번째 전이고, 대기열 `tidy-pull-denied-by-auto-mode`(새 항목, 1회차)에 둔다. 커밋 길이는 대기열 `docs-only-commit-precommit-slow-again`에 41회차를 더했다.
- 만료할 대기열 항목은 없다(`tools/queue_open_rows.py`를 이 워크트리와 `--ref origin/dev` 두 번 돌렸다).

## 다음

- 결정표의 줄은 하네스 chore 배치다(portal-admin의 마지막 티켓이 병합됐고, `tools/queue_open_rows.py`의 "회차 5 이상" 줄에 열린 항목이 여럿이다). 항목을 고르고 티켓으로 나누는 지시문과 새 세션 열기는 하지 않았다. 이 세션은 다른 세션이 연 곁 세션이고 맡은 일이 출시까지였으며, 보고는 연 세션에 간다.
- 주 체크아웃 미갱신: 루트는 dev. 새 세션은 `tidy-checkouts`를 먼저 돈다.
