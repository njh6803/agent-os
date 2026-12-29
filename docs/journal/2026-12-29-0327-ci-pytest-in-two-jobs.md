# 2026-12-29 (03:27) CI의 파이썬 시험을 잡 둘로 나누기 (harness ci-pytest-in-two-jobs)

브랜치 `chore/ci-pytest-in-two-jobs`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `b496edf6`. 클라우드가 처음 딴 브랜치 이름은 `claude/…` 꼴이라 저장소 규약의 이름으로 바꿨다.

## 사용자 프롬프트

> 클라우드 세션에서 진행할 작업있을까? 로컬세션 확인해서 중복되지 않게

> CI 시험 나누기 시작

> 승인하고 병합

첫 물음에는 열린 대기열과 다른 세션을 보고 이 일(대기열 `ci-python-job-timeout-again`)을 권했다. 로컬 세션의 커밋하지 않은 변경은 여기서 볼 수 없다.

## 본 것

- 잡 시간. PR #804의 `python` 잡이 24.5분, PR #805가 22.6분, dev 푸시 셋이 18.8분에서 21.1분이었다. PR #802는 25분에 취소됐다. `gh api`의 잡 시각으로 손으로 읽었다.
- 시험의 몫. dev `b496edf6`의 실행 52309769081 로그에서 시험 10938개가 1059초였고, `tests/tools` 348초, `tests/widget_admin` 278초, 나머지 433초였다. 진행 줄은 72개마다 하나라 그 안의 시간은 고르게 나눈 어림이다. 처음에는 커밋하지 않은 스크립트로 셌고, 셀프 리뷰 뒤 `.scratch/harness/probes/ci_test_seconds_by_folder.py`로 옮겨 같은 수를 다시 냈다.
- 시험 밖의 단계는 PR #804에서 약 1분(pyright 39초가 가장 길다)이라, 그것만 떼서는 제한에서 멀어지지 않는다.

## 한 일

- 새 잡 `python-tools-widget-admin`이 `tests/tools`와 `tests/widget_admin`을 돌고, `python` 잡이 그 둘을 `--ignore`로 뺀 나머지와 정적 검사를 돈다. 제한 시간은 둘 다 25분 그대로다.
- 시험을 먼저 썼다. `tests/tools/test_ci_scope.py`의 새 단언 셋이 새 잡이 없다는 까닭으로 빨간 것을 보고 `ci.yml`을 고쳤다.
- 두 명령이 모은 시험은 7521개와 3417개, 합이 10938개이고 겹침이 0이었다(목록을 손으로 맞댔다).
- 변이 표 `.scratch/harness/probes/ci_python_split_mutations.toml`의 다섯이 모두 고른 단언에서 빨갰다.
- ADR 0035에 이력 2026-12-29를 더했다. 대기열 항목은 ADR이 필요 없다고 적었지만, CI를 한 프로세스로 두는 결정의 문장에 닿고 대가(앞 시험이 남긴 것 때문에 뒤 시험이 깨지는 실패 가운데 다른 잡으로 갈린 둘 사이의 것을 CI가 보지 못한다)가 생긴다. ADR 0030·0038의 `python` 잡 문장에도 표시를 달았다.

## 셀프 리뷰 (`/code-review`, 커밋 전)

본 범위는 base `b496edf6`의 작업 트리(커밋 0)다. 표준 축은 Major 1, Minor 4, 판단 2와 Nit, 명세 축은 Critical·Major 없이 Minor 4, Nit 2였다.

고친 것:

- (표준 Major) 카나리아 명세 `.scratch/harness/probes/canary/next_session_ci_job_count.toml`이 옛 문구 "검사 아홉 잡"을 기대했다. "검사 열 잡"으로 고치고 다시 돌렸다(아래 확인).
- (두 축) `CLAUDE.md` 검증 명령 절의 "한 프로세스에서만 나는 실패는 CI가 본다"에 "CI가 시험을 나눈 두 잡 사이의 것은 못 본다"를 더했다.
- (두 축) ADR 0035 이력의 첫 대가가 "손으로 치는 `uv run pytest -q`에서만 난다"고 닫아 적었다. 러너(xdist)의 작업자 하나가 두 시험을 함께 맡으면 거기서도 난다. "갈린 두 시험 사이의 것은 손으로 치는 `uv run pytest -q`가 보고, 러너(xdist)는 두 시험을 우연히 같은 프로세스에 맡길 때만 본다"로 고쳤다. `operations.md`가 다른 뜻으로 쓰는 "부딪힘"도 이 이력에서 뺐다.
- (두 축) 폴더별 시간의 근거를 커밋한 프로브 `ci_test_seconds_by_folder.py`로 옮겼다.
- (두 축) 새 시험이 `uv run pytest `로 시작하는 줄만 봐서 `uv run python -m pytest`나 `uv run --frozen pytest`로 시험을 도는 잡을 놓쳤다. `pytest`가 든 줄을 모두 보고, 시험 단계에 `if:`가 없는 것도 본다. `PYTEST_ADDOPTS`처럼 환경으로 고르는 길은 못 보는 것에 적었다.
- (명세) 티켓이 "그 뒤로도 시험이 늘어" PR #804가 24.5분이 됐다고 적었다. #804는 시험이 23개 많은데 pytest는 1364초로 #802의 1399초보다 짧아 까닭이 틀렸다. 그 구절을 뺐다. ADR에는 느린 실행에서 긴 쪽이 약 830초일 것이라는 어림을 더했다(626초에 1399/1059를 곱했다).
- (명세) ADR의 "1분 남짓"을 "1분 안팎"으로, (표준) 수집 수에 잰 커밋을, `tech.md`의 겹친 문장을 하나로 고쳤다.

남긴 것과 이유:

- (표준) ADR 0038의 근거 문장에 이력 표시를 달자는 지적은 받지 않았다. 결정할 때의 근거를 적은 문장이고, `.claude/rules/adr.md`가 그런 문장에는 달지 않는다고 정한다.
- (표준, 판단) 두 잡의 gdb 설치와 pytest 단계가 겹친다. 잡마다 단계를 되풀이해 적는 것은 `ci.yml`의 다른 잡도 같아 둔다.

## 확인

- 나눈 두 명령을 CI와 같은 인자로 이 컨테이너에서 나란히 돌렸다(손으로 봤다). `python` 잡 몫 3417 passed, 628초. 새 잡 몫 7526 passed, 814초. 합 10943은 이 브랜치의 전체 시험 수와 같다(이 브랜치가 시험을 다섯 더했다). 문서와 `test_ci_scope.py`를 셀프 리뷰 뒤에 고쳤으므로, 고친 뒤 그 파일과 카나리아·ADR 표시·표 검사의 시험을 다시 돌려 375 passed였다.
- 두 묶음을 나란히 돌린 시간이라 CI의 시간이 아니다. CI의 시간은 이 PR의 실행에서 읽는다.
- 변이 표의 다섯을 시험을 넓힌 뒤 다시 돌려 모두 기대대로 빨갰다. 다섯째는 앞에 환경 변수와 `python -m`이 붙은 명령으로 바꿨다.
- 카나리아 `next_session_ci_job_count.toml`은 통과 4 · 실패 0이다(대조군 `aa215fa`, claude 2.1.358). 고친 `merge.md`가 새 세션에 실린다.
- 첫 커밋의 pre-commit이 전체 검사를 돌아 모두 지났다(pytest 879초, web-verify 412초, 버그 축 서브에이전트의 시험 수집과 겹쳐 돌았다).
- 정적 검사: ruff 둘, pyright, import-linter, 지침 검사, 타입 우회 검사, 표 검사, ADR 표시 검사, 커밋 검사가 모두 0으로 끝났다. zizmor는 리뷰 전 `ci.yml`에서 0이었고 그 뒤 `ci.yml`은 고치지 않았다.

## 커밋 첫 시도의 빨강

첫 커밋이 "`pre-commit` not found"로 바로 끝났다. 앞서 돌린 카나리아의 대조군이 임시 워크트리에서 `claude -p` 세션을 띄웠고, 그 세션의 시작 훅(`tools/hook_session_web_deps.py`)이 `pre-commit install`을 쳐 함께 쓰는 `.git/hooks`가 그 임시 폴더의 파이썬을 가리키게 됐다. 카나리아가 끝나며 그 폴더를 지웠다. `.git/hooks/pre-commit`의 `INSTALL_PYTHON` 줄로 손으로 봤다. `uv run pre-commit install`로 되돌리고 다시 커밋했다.

## PR 직전 보안 리뷰 (`/security-review`)

지적 0. 새 잡의 권한·자격 증명·액션 판·서비스가 `python` 잡과 같고, `rg` 설치 줄은 자리만 옮겼으며, `verify`가 새 잡의 실패·취소·건너뜀에서 빨갛다는 보고다. 첫 커밋이 막힌 때라 그 명령이 모은 diff는 비었고, 서브태스크에 `git diff b496edf6`을 넘겨 봤다.

## PR 직전 버그·성능 리뷰 (`bug-perf-review`)

Critical·Major·Minor 0, Nit 3이고 셋 다 유효다. CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다.

고친 것:

- ADR 0035 이력의 첫 대가. xdist 문장이 프로세스 밖에 남긴 것(파일, git 설정, 데이터베이스)까지 덮었다. "러너(xdist)는 앞 시험이 프로세스 안에 남긴 것(환경 변수, 모듈의 값)이면 두 시험을 우연히 같은 프로세스에 맡길 때만 본다"로 좁혔다.
- 같은 이력의 "지금" 문단. 25분에 취소된 것은 실행 52262704810의 첫 시도이고 다시 돌린 둘째 시도는 지났다고 적었다.
- `test_ci_scope.py`가 `continue-on-error`를 보지 않았다. 그 줄을 단 잡은 시험이 빨개도 `verify`가 성공으로 읽는다. 옛 `python` 잡에도 있던 빈틈이지만 단언 하나라 이 PR에서 막았고(`test_어느_잡도_실패를_성공으로_넘기지_않는다`), 변이 표에 여섯째로 넣어 빨간 것을 봤다.

남긴 것은 없다.

## 회고

후보 7개: 승인 4, 기각 3, 넘김 0.

| 후보 | 판정 | 근거(retro 4단계) |
|---|---|---|
| 카나리아의 대조군 세션이 저장소의 git 훅을 지워질 폴더로 돌려놨다 | 승인(고침) | 커밋이 막혔다. 대기열 `canary-control-session-rewires-git-hooks` 1회차. 훅과 그 시험을 고치는 일이라 이 PR에 싣지 않는다 |
| 잡 수를 고치며 그 수를 기대하는 카나리아 명세를 두고 왔다 | 승인(회차) | 열린 항목이 처방한 사건이다. `stale-web-design-canaries` 7회차 |
| 까닭을 대 보지 않고 티켓에 사실로 적었다 | 승인(회차) | 구현 때 실리는 근거 절을 어겨 리뷰가 잡았다. `adr-evidence-stronger-than-journal` 11회차 |
| ADR의 근거 수치를 커밋하지 않은 스크립트로 셌다 | 승인(회차) | 같은 근거 절을 어겨 리뷰가 잡았다. 대기열 `adr-number-from-uncommitted-script` 1회차 |
| ADR의 대가를 "에서만 난다"로 닫아 적었다 | 기각 | `code-review` 두 브리프의 주장 검증이 잡도록 둔 기준이고 셀프 리뷰가 잡았다 |
| 새 시험이 명령의 꼴 하나만 봤다 | 기각 | 두 축이 잡도록 둔 기준이고 셀프 리뷰가 잡았다 |
| 훅이 막은 명령(맨 `python`, 긴 heredoc, 하위 폴더로 `cd`) | 기각 | 있는 훅이 그 자리에서 막았다 |

이 세션에서 반영한 후보는 없다. 만료할 대기열 항목은 없었다.

## PR의 첫 CI와 봇 회차 (PR #807)

머리 `442ab4b0`의 실행 52364934365에서 `python` 잡이 741초(시험 646초, 3417 passed), 새 잡이 634초(시험 579초, 7527 passed)였다. 합 10944개는 같은 커밋에서 `uv run pytest -q --collect-only`가 모은 수와 같다. 빨간 것은 `ticket`과 그것을 읽는 `verify`뿐이고, 티켓이 `in-progress`라 뜻한 것이다. `python` 쪽 시험은 어림(433초)보다 길었다. 폴더별로는 `tests` 바로 아래가 230초에서 399초로 가장 많이 늘었다(`ci_test_seconds_by_folder.py`). 실행 하나씩이라 러너의 속도 때문인지는 가르지 못했다.

나누지 않은 다른 PR의 `python` 잡은 같은 날 19.3분에서 23.8분이 걸렸고(PR #804·#805·#806·#808·#810의 머리), PR #809의 것은 25분 제한에 걸려 취소됐다(검사의 주석이 "The job has exceeded the maximum execution time of 25m0s"다). 모두 `gh api`로 손으로 읽었다.

claude-review의 첫 회차는 지적 없음이다. CodeRabbit은 요청 두 번(19:06, 20:03 UTC)에 모두 무료 한도로 답해 리뷰하지 않았다.

dev에 PR #805와 #810이 병합되며 `CLAUDE.md`의 검증 명령 절 한 줄에서 충돌했다. dev의 문서 범위 표현과 이 브랜치의 단서를 모두 남겨 병합 커밋으로 풀었고, 그 커밋의 pre-commit 전체가 통과했다(pytest 902.4초, web-verify 408.7초). dev가 들인 새 시험 파일(`tests/tools/test_convert_public_docs.py`)은 폴더대로 새 잡에 든다.

## 둘째 봇 회차와 승인

- 머리 `7757bac3`의 실행 52416515871에서 `python` 잡이 719초(3417 passed), 새 잡이 756초(7551 passed)였다. 긴 쪽이 이번에는 새 잡이다. 빨간 것은 `ticket`과 `verify`뿐이었다(`gh api`로 손으로 읽었다).
- claude-review 둘째 회차의 Nit 하나(ADR 0030 본문에 옛 잡 이름이 남았다)는 보류했다. ADR 본문의 바뀐 문장은 고치지 않고 `(바뀜: …)` 포인터를 단다. PR 코멘트에 까닭을 남겼다.
- CodeRabbit의 첫 회차(00:25 UTC의 요청에 답했다)는 Minor 하나다. ADR 0038의 포인터가 가리키는 ADR 0035 이력에 `rg` 설치 자리가 옮겨졌다는 말이 없었다. 유효해서 그 이력의 "바뀌는 것" 문단에 두 문장을 더했다.
- 사용자에게 ADR 0035 이력(위 `rg` 문장 포함)과 헌법 3.4.1의 문구를 승인하고 검사가 통과하면 병합할지 물었고, 답은 "승인하고 병합"이다.
- 승인을 기다리는 사이 dev에 PR #811과 #808과 #806이 병합됐다. 충돌이 없어 그대로 푸시하려 하자 `hook_push_behind_main`이 뒤처진 푸시를 막았고, 그 안내대로 dev를 합쳤다. 바뀐 파일은 이 PR과 겹치지 않는다.

## 다음

1. 이 티켓에서 뒤로 넘긴 일은 없다. 회고가 올린 고침 `canary-control-session-rewires-git-hooks`는 대기열에 있다. 그것이 고쳐지기 전에는 카나리아를 돌린 뒤 `uv run pre-commit install`을 치고 커밋한다.
2. 병합 뒤의 다음 작업은 `next-session` 결정표로 고른다. 프론티어는 `portal-login`이고, 막힌 것이 없는 티켓은 `.scratch/portal-login/issues/04-login-button-reaches-the-login-server.md`다.
