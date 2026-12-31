# 백업과 진단 모으기 (deploy-package 09)

세션 제목: `feature/09-backup-and-diagnostics`

## 사용자 프롬프트

붙여 넣은 다음 작업 지시문이 전부였고, 사용자의 다른 말은 없었다.

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/09-backup-and-diagnostics.md
>
> 다음 작업: .scratch/deploy-package/issues/09-backup-and-diagnostics.md. 세 곳의 백업과 진단 모으기를 `bash manage.sh backup`과 `bash manage.sh diag` 명령 하나씩으로 한다
> 다음 단계: 구현
> 어디서: 새 세션. 사용자가 클라우드 세션과 겹치지 않는 티켓을 PC에서 하나 더 돌리라고 했다. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/09-backup-and-diagnostics.md
> 브랜치: feature/09-backup-and-diagnostics
> 모델: Sonnet 5.6 / high
> 읽을 것: .scratch/deploy-package/issues/07-stop-and-status.md의 "메모"(상태 보기의 글을 진단에 담을 때의 전제), 일지 docs/journal/2026-12-31-0512-offline-transfer-for-closed-networks.md의 "다음"(manage.sh에서 이 기계의 경로를 docker에 넘길 때 host_path를 지나게 하는 까닭)
> 이어받을 상태: 없음
> 확인할 선행 조건: 같은 기능의 티켓 04(PR https://github.com/njh6803/agent-os/pull/882)를 클라우드 세션이 마무리하고 있고, 이 티켓과 같은 deploy/reference/manage.sh와 tests/tools/test_manage.py를 고친다. 04가 병합되면 origin/dev를 합쳐 맞추고, 04의 브랜치는 끌어오지 않는다. 05, 06, 08은 이 세션이 맡지 않는다. 티켓의 "리눅스의 진짜 Docker로 한 번 본다"는 이 PC의 WSL Ubuntu에서 볼 수 있을 것으로 본다. 거기서 docker(Docker Desktop의 엔진)와 openssl과 root는 확인했고, 기능의 프로브를 돌려 보지는 않았다. 프로브가 쓰는 포트가 비었는지 먼저 보고, 이 PC에 이미 떠 있는 컨테이너는 다른 세션의 것이니 멈추거나 지우지 않는다. 이 PC에서 전체 검사가 다른 세션과 겹치면 메모리가 모자라 죽은 기록이 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
> 이번 요청 범위: PR과 병합까지

## 결정

- `diag`의 인자는 시각 이름의 폴더를 만들 **자리**(윗폴더)로 읽었다. 티켓의 "다른 자리를 인자로 줄 수 있다"가 근거다.
- 진단의 상태 보기 글은 `manage.sh status`를 자식 프로세스로 돌려 담는다. 운영자가 보는 글과 같고, `cmd_status`를 직접 부를 때와 달리 `set -e`가 꺼지지 않는다.
- 백업 실패가 "데이터베이스가 없어서"인지는 오류 글이 아니라 `compose ps -q <DB 서비스>`가 비었는지로 가른다.
- 진단에서는 잇는 네트워크를 만들지 못해도 상태 글과 판 번호를 담는다(하위 셸에서 부른다). 백업은 그 자리에서 끝낸다.
- 인자 폴더를 절대 경로로 바꾸는 `folder_path`는 04가 더한 `absolute_path`를 부른다(같은 판정의 중복을 없앴다). `offline`의 폴더 인자에도 이 함수를 쓴다. 그래서 `offline`은 따옴표로 준 `~/x`를 `$HOME/x`로 푼다(전에는 `$PWD/~/x`).
- 진짜 Docker 프로브는 복사한 `compose.yaml`의 `name:`을 `agent-os-p09`와 `rag-engine-p09`로 바꾼다. WSL이 함께 쓰는 Docker Desktop에 2026-12-01에 만든 `agent-os_*`, `rag-engine_*` 볼륨이 있어, 끝의 `down --volumes`가 거기에 닿지 않게 하려는 것이다.
- WSL에는 `uv`가 없고 Python 3.10이라, 이미지와 Agent OS 묶음은 Windows에서 `--prepare`로 만들고 WSL은 `--prepared`로 받는다. WSL은 워크트리를 `/mnt/c`로 읽는다.

## 번복하거나 고친 것

- 티켓 03(PR 871)의 시험 `test_한쪽의_env_를_…`는 윈도에서 실패하고 있었다. Git Bash가 `%TEMP%` 아래 경로를 `/tmp/...`로 보인다. `origin/dev`의 시험 사본을 돌려 같은 실패를 확인하고, 단언을 정규식으로 고쳤다.
- 티켓 10의 `test_override_를_쓰지_못하면_…`도 윈도에서 실패하고 있었다. `C:\Program Files\Git\bin\bash.exe`가 `/usr/bin`을 `PATH` 앞에 붙여 가짜 `mv`가 가려진다. `origin/dev`의 `manage.sh`로 같은 실패를 확인하고, `BASH_ENV`의 `mv` 함수로 바꿨다.
- 04(`#882`)와 `#888`이 병합돼 `origin/dev`(`c6dd2c07`)를 빨리 감기로 합쳤다. `test_manage.py`의 충돌 두 곳은 양쪽을 모두 남겼고, `manage.sh`는 자동으로 합쳐졌다.
- 위의 두 고침은 커밋 전에 `origin/dev`에 다른 세션의 같은 고침(`#889`, `e3105b94`)이 들어와 버렸다. `origin/dev`(`9bb63557`)를 빨리 감기로 합치고, 충돌한 두 자리는 `origin/dev`의 것을 남겼다. `test_manage_offline.py`는 이 브랜치의 변경이 없어졌다.

## 검사

`folder_path`를 고친 뒤에 돌린 것이다.

- `uv run pytest tests/tools/test_manage.py tests/tools/test_manage_offline.py -q -n 4`: 226 passed.
- `uv run ruff check .`: All checks passed. `uv run ruff format --check .`: 3652 files already formatted.
- `uv run pre-commit run shellcheck --files deploy/reference/manage.sh`: Passed.
- `uv run pyright`(시험 두 파일과 프로브의 사본): 0 errors. 저장소 전체는 dev를 합치기 전에 0 errors였다.
- 진짜 Docker 프로브(`.scratch/deploy-package/probes/backup_diag_real/`): 둘째 실행이 측정 22회차, 측정 아님 0회차, 종료 0. 결과 표는 그 폴더의 `README.md`다. 첫 실행은 3회차가 측정이 아니었고, 프로브가 `*.failed.json`을 백업 파일로 센 탓이라 판정을 고쳤다.
- Compose 2.20.2의 실행 파일은 이 PC에 없어 보지 않았다.
- `probes/README.md`에 `up_real/` 줄이 둘이어서 옛 것(`2026-12-31에 웹 이미지의 빌드 맥락 repo를 더해…` 문장이 없는 줄) 하나를 지웠다.

## 셀프 리뷰

범위는 base `c6dd2c07`, 파일 8개, 커밋 0개, 미추적 0개다. 표준 축(sonnet/high)은 Critical 0, Major 1, 명세 축은 Critical 0, Major 0, Minor 2, Nit 5였다.

고친 것:

- (표준 Major, 명세 Minor) 프로브의 로그 줄 판정이 로그 줄이 0개여도 통과했다. `len(logs) > 0`을 조건에 더했다. 앞선 실행의 출력에는 진단 회차마다 8줄이 있었다.
- 프로브의 README가 단언보다 셌다. 볼륨마다 파일이 정확히 하나 늘고, 실패는 `종료 1`이며, `up` 안내가 실패한 곳의 수만큼 나오게 판정을 조였다.
- (명세 Minor) 네트워크를 상태 글보다 먼저 만들어 "네트워크가 없다"가 진단에 남지 않았다. 상태 글을 담은 뒤에 만들게 하고 명세 "관리 명령"의 문장도 맞췄다.
- `.env`가 없는 쪽의 안내가 "없으면 … 있으면 …"으로 두 갈래를 다 적었다. 없을 때는 `setup`만 말한다.
- 진단 명령이 이름이 아닌 글을 내면 버렸다. 화면에 보인다.
- 진단 묶음을 담았는지를 `rows[2]`의 문구가 아니라 변수로 가른다.
- `manage.sh` 머리 주석의 `mkdir`을 부르는 자리에 진단 폴더를 더했다.
- 빠진 시험을 더했다(네트워크를 만들지 못한 진단, `.env`가 없는 백업, `~/`로 준 진단 자리, 상태 글 뒤에 네트워크를 만드는 순서, 이름이 아닌 글의 화면). 변이 다섯을 넣어 다섯 모두 빨강을 봤다.
- 프로브에 안내대로 `up` 뒤에 `backup`을 다시 치는 회차와, 네트워크가 없을 때 `diag`를 치는 회차를 더했다.
- 일지의 "직접 부를 때처럼"을 "달리"로 고치고, `offline`의 `~/` 동작이 바뀐 것을 적었다.

남긴 것:

- 설정을 읽지 못한 곳은 표에 종료 코드가 없다. 백업 명령을 부르지 않아 코드가 없다.
- `backup_one`이 부르는 쪽의 `rows`와 `advice`를 채운다. 같은 파일의 `offline`이 `OFFLINE_ROWS`를 같은 방식으로 쓴다. "출력 인자를 쓰지 않는다"는 파이썬의 객체와 리스트를 두고 적은 줄이다.
- 판 번호 셋을 읽는 호출이 `cmd_status`와 `cmd_diag`에 겹친다. 보이는 이름이 서로 다르고 두 곳뿐이다.

셀프 리뷰를 반영한 뒤에 다시 돌린 것:

- `uv run pytest tests/tools/test_manage.py -q -n 4 -k "진단 or 백업"`: 29 passed. 그 뒤 시험 하나의 단언을 넓혔고 변이 도구의 기준선으로 그 시험이 통과하는 것을 봤다.
- `uv run ruff check tests/tools/test_manage.py`, 프로브의 `ruff format`·`ruff check`: 통과. `uv run pyright` 시험 두 파일: 0 errors. `uv run pre-commit run shellcheck --files deploy/reference/manage.sh`: Passed.
- 진짜 Docker 프로브: 측정 28회차, 측정 아님 0회차, 종료 0. 이미지와 Agent OS 묶음은 `--prepare`로 다시 만들었다.

## 인계

셀프 리뷰(`/code-review`)를 부른 자리에서 컨텍스트가 문턱(20만 토큰)을 넘어 인계한다. 그 리뷰는 밟지 않았고 새 세션이 한다. 프로브가 컨테이너를 띄운 채 돌고 있어서, 프로브가 끝난 뒤에 세션을 열었다.

남은 일: 셀프 리뷰와 반영, 커밋, 티켓 09의 Status를 `done`으로 바꾸고 검증 명령 줄 체크, `uv run python tools/plan_table.py`, PR(base `dev`), 병합.

지시문:

```
다음 작업: .scratch/deploy-package/issues/09-backup-and-diagnostics.md. 백업과 진단 모으기의 구현을 셀프 리뷰하고 커밋, PR, 병합까지 마친다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/deploy-package/issues/09-backup-and-diagnostics.md
브랜치: feature/09-backup-and-diagnostics
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: 일지 docs/journal/2026-12-31-2019-backup-and-diagnostics.md
이어받을 상태: 인계: 셀프 리뷰 직전. 구현, 시험, 진짜 Docker 확인까지 마쳤고 커밋하지 않은 변경이 워크트리에 있다. 셀프 리뷰(/code-review, 고정점 origin/dev)부터 한다. 이 PC에 이미 있는 컨테이너와 볼륨은 다른 세션과 사용자의 것이라 멈추거나 지우지 않는다. 일지: docs/journal/2026-12-31-2019-backup-and-diagnostics.md
확인할 선행 조건: 커밋의 전체 검사가 다른 세션과 겹치면 메모리가 모자랄 수 있다(대기열 run-checks-out-of-memory-with-parallel-sessions)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T12:35:31Z

## 둘째 세션: 셀프 리뷰와 커밋

세션 제목: `feature/09-backup-and-diagnostics`. 사용자 프롬프트는 위 지시문을 붙여 넣은 것이 전부였고, 다른 말은 없었다.

- 셀프 리뷰와 반영은 위 "셀프 리뷰" 절, `origin/dev`를 합치며 버린 고침은 "번복하거나 고친 것" 절이다.
- 커밋 `0a1a43a9`의 pre-commit이 통과했다(ruff 둘, `tools/run_checks.py`의 검사 전부(pytest, web-verify, pyright 둘, lint-imports, run-hooks 등), shellcheck, 마크다운 표, 줄 구분 문자, 변이 표, 커밋 메시지). 그래서 티켓의 검증 명령 줄은 다음 커밋에서 표시한다.
- `quotes` 검사가 이 일지의 따옴표 한 줄을 인용 아님으로 경고했고, 따옴표를 뗐다.
- 커밋 뒤에 컨텍스트가 문턱(20만 토큰)을 넘어 인계한다. 남은 일: 티켓 09의 `Status:`를 `done`으로 바꾸고 검증 줄 체크, `uv run python tools/plan_table.py`, 커밋(일지 포함), `git-pr`로 PR(base `dev`), 봇 리뷰 반영, 병합.

지시문:

```
다음 작업: .scratch/deploy-package/issues/09-backup-and-diagnostics.md. 백업과 진단 모으기의 커밋을 PR로 올리고 병합까지 마친다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/deploy-package/issues/09-backup-and-diagnostics.md
브랜치: feature/09-backup-and-diagnostics
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: 일지 docs/journal/2026-12-31-2019-backup-and-diagnostics.md
이어받을 상태: 인계: 커밋 뒤. 셀프 리뷰를 반영한 커밋 0a1a43a9까지 했고(pre-commit 통과) 일지의 뒷부분은 커밋하지 않은 채 워크트리에 있다. 남은 일은 티켓 done 표시와 검증 줄 체크, plan_table.py, 그 커밋(일지 포함), PR, 리뷰 반영, 병합이다. 이 PC에 이미 있는 컨테이너와 볼륨은 다른 세션과 사용자의 것이라 멈추거나 지우지 않는다. 일지: docs/journal/2026-12-31-2019-backup-and-diagnostics.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T13:57:22Z

## 셋째 세션: 티켓 닫기와 PR

세션 제목: `feature/09-backup-and-diagnostics`. 사용자 프롬프트는 둘째 세션의 지시문을 붙여 넣은 것이 전부였고, 다른 말은 없었다.

- 티켓 09의 체크박스를 모두 채우고 `Status:`를 `done`으로 바꿨다. `uv run python tools/plan_table.py`를 돌렸고 `.scratch/plan.md`는 바뀌지 않았다.
- 기능의 마지막 티켓이 아니라서 `끝:` 줄과 기능 단락은 싣지 않는다. 명령 둘이 더해질 뿐 운영자가 올릴 때 손댈 것이 없어 PR 제목에 느낌표도 없다.
- 열린 PR `#893`(티켓 05)과 `#894`(티켓 08)가 `manage.sh`, `test_manage.py`, 명세, `probes/README.md`를 함께 고친다(`tools/sibling_overlap.py`가 찍었다). 나중에 병합하는 쪽에서 글자가 충돌할 수 있다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트의 보고다. CodeRabbit CLI 0.7.5가 `review_completed`, findings 3을 냈고 `coderabbit auth status`는 `Seat: not assigned`였다. 서브에이전트의 트리아지는 유효 1건, 오탐 2건이고 Critical·Major는 없다.

- (유효, Minor) 프로브의 "서버들을 멈췄을 때" 백업 회차와 "서버와 데이터베이스를 멈췄을 때" 진단 회차가 컨테이너가 멈춘 것을 단언하지 않고 측정으로 셌다. 두 회차에 앞뒤로 같은 컨테이너가 `exited`라는 조건을 더하고 다시 돌렸다. 두 회차 모두 측정이었다. 전체는 측정 27회차, 측정 아님 1회차, 종료 1이다(프로브가 찍었다). 측정이 아닌 것은 시작 전의 컨테이너가 그대로인지 보는 회차다. 다른 프로젝트의 `rag-release01-test-postgres-1`이 없어졌다. 이미지를 짓기 전의 `docker ps`에는 있었고 실행 뒤의 `docker ps -a`와 `docker network ls`에는 그 컨테이너도 그 프로젝트의 네트워크도 없었다(손으로 봤다). 프로브의 `clean_up`은 자기 두 프로젝트와 잇는 네트워크만 지우므로 다른 세션이 내린 것으로 본다(어림).
- (오탐) 이름을 바꾸기 전에 실패하면 원래 프로젝트에 `down --volumes`가 간다는 지적: `clean_up`은 `.env`가 있는 폴더에만 `down`을 치고, `.env`는 이름을 바꾼 뒤에 생긴다(코드를 읽은 것이다).
- (오탐) 라벨 없는 `agent-os-p09_backups` 볼륨이 지워질 수 있다는 지적: 누군가 프로브 전용 이름의 볼륨을 손으로 만든 때에만 성립한다. Compose가 그런 볼륨을 지우는지는 확인하지 않았다.

## `dev`에 rebase

PR 전에 티켓 05(`#893`)가 병합돼 `origin/dev`(`38ecbde6`)에 rebase했다. 충돌은 `test_manage.py` 두 곳과 `probes/README.md` 한 곳이었고 양쪽을 모두 남겼다. `manage.sh`와 명세는 자동으로 합쳐졌다. 푼 뒤 `uv run pytest tests/tools/test_manage.py tests/tools/test_manage_offline.py -q -n 4`는 267 passed였고 ruff, pyright(`test_manage.py`), shellcheck(`manage.sh`)도 통과했다. 진짜 Docker 프로브는 rebase 전의 코드로 돌린 것이고 다시 돌리지 않았다.

## PR과 인계

- 푸시하기 전에 `origin/dev`가 `acb6456a`(answer-eval 20, 화면 코드)로 한 번 더 움직여 rebase했다. 겹치는 파일이 없어 전체 검사는 다시 돌리지 않고 PR의 CI에 맡겼다. 프로브 기록의 기점은 rebase 뒤에도 남는 커밋 `9bb63557`로 적었다.
- PR `#897`(base `dev`)을 열었다. 연 직후의 검사는 통과 3, 대기 9, 실패 0이었다(`get_status`가 보였다). `@coderabbitai review` 코멘트는 남기지 않았다.
- 프로브 커밋을 띄운 뒤 `커밋 뒤` 인계 계기가 왔고 넘기지 않았다. 이 세션의 지시문이 `인계: 커밋 뒤`로 시작해서다(`handoff.md` 1). PR을 연 뒤의 계기로 넘긴다.
- 이 세션의 제목은 `feature/09-backup-and-diagnostics`였다.

지시문:

```
다음 작업: .scratch/deploy-package/issues/09-backup-and-diagnostics.md. 연 PR https://github.com/njh6803/agent-os/pull/897 의 CI와 봇 리뷰를 반영해 병합까지 마친다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/deploy-package/issues/09-backup-and-diagnostics.md
브랜치: feature/09-backup-and-diagnostics
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: 일지 docs/journal/2026-12-31-2019-backup-and-diagnostics.md
이어받을 상태: 인계: PR 연 뒤. 구현과 셀프 리뷰, PR 직전 리뷰까지 끝났고 merge.md 2(봇 회차)부터 한다. 첫 @coderabbitai review 코멘트는 아직 남기지 않았다. 일지의 마지막 절은 커밋하지 않은 채 워크트리에 있다. 이 PC의 컨테이너와 볼륨은 다른 세션과 사용자의 것이라 멈추거나 지우지 않는다. 일지: docs/journal/2026-12-31-2019-backup-and-diagnostics.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T15:58:07Z

인계 못함 PR 연 뒤: `tools/open_session.ps1`이 `fired=`와 `page=` 뒤에 폴더 경로를 찾지 못했다는 오류로 멈춰 보내지 않았다(`stale=1`). 덧붙은 까닭은 입력창 가까이의 '환경:' 버튼이 6개라 새 세션의 것을 가를 수 없다는 것이었다. 대기열 `open-session-env-button-not-found`의 8회차(버튼 4개)와 같은 모양이다. 같은 파일로 다시 돌리지 않았다. 제목을 `feature/09-backup-and-diagnostics`로 되돌리고 이 세션에서 봇 회차와 병합을 잇는다. 새 세션 화면에 지시문이 남아 있어 사용자에게 보내지 말고 지워 달라고 알렸다.

## 봇 회차

- `claude-review`는 `7805b78b`에서 "지적 없음"이었다.
- CodeRabbit은 `@coderabbitai review`에 무료 리뷰 한도(다음 리뷰까지 34분)로 답해 리뷰가 없었다. 보안·버그·성능 축은 위 "PR 직전 리뷰"의 CLI 결과가 대신하고, PR 본문 체크리스트에 적혀 있다(`docs/constitution/operations.md` 리뷰 파이프라인).
- `tools/wait_ci.py`가 `gh`의 60초 초과 세 번으로 종료 4로 끝났다. `gh pr checks`가 응답하는 것을 보고 다시 띄웠고, `7805b78b`의 검사는 모두 통과했다(`llm`은 건너뜀).
- 회고 커밋을 푸시한 뒤(`cd1e841a`) 다시 요청하자 CodeRabbit이 리뷰를 마쳤다(첫 회차). `claude-review`는 다시 "지적 없음"이었다. CodeRabbit의 지적 둘은 모두 Minor이고 둘 다 고쳤다.
  - `diag`의 상태 글이 도중에 잘려도 `담았습니다`와 종료 코드 0이었다. 파일에 쓰는 `cat`의 코드를 보게 고쳤다. 앞부분만 쓰고 실패하는 `cat`을 넣은 시험이 고치기 전에 빨갰고(종료 0), 고친 뒤 `-k 진단` 19개가 통과했고 ShellCheck도 통과했다.
  - 프로브의 두 자리(`check_backup`, `measure`의 첫 회차)가 회차 안에서 예외가 나면 정해지지 않은 변수를 읽었다. 실패 출력을 회차 안으로 옮기고 `ok`를 먼저 정했다. 오류가 난 길만 바꾼 것이라 진짜 Docker 프로브는 다시 돌리지 않았다.
- 반영 커밋의 첫 pre-commit은 부하에서만 빨간 시간 시험 둘로 막혔다(11,938개 통과, 2,232초). `tests/adapters/test_model_check.py`의 `test_openai_compatible_답이_늦는_서버는_기한_뒤_시간_초과다`와 `tests/worker/test_worker_process.py`의 `test_데이터베이스에_닿지_못하면_1로_끝난다`다. 뒤의 것은 따로 돌리면 지났고 앞의 것은 따로 돌려도 한 번 더 빨갰다. 이 PC에는 `rag-engine`과 이 저장소의 다른 전체 시험이 함께 돌고 있었고 CPU는 100%였다. 커밋하지 않은 스크래치 스크립트로 같은 호출을 열 번씩 돌려 손으로 보니, 기한 0.3초에서는 요청이 가짜 서버에 9번 닿았고(한 번은 1.39초가 걸렸다) 기한 10초에서는 10번 모두 0.03초 안에 닿았다. 이 브랜치는 `src/`와 두 시험 폴더를 고치지 않았다. 대기열 306과 같은 종류라 ADR 0036대로 시험은 고치지 않고 다른 세션의 시험이 끝난 뒤 커밋을 다시 친다.

## 회고

후보 8개: 승인 4, 기각 4, 넘김 0.

승인:

- 인계 열기가 '환경:' 버튼 6개로 보내기 전에 멈췄다(도구의 고침, 열린 항목이 이미 처방) → `open-session-env-button-not-found` 13회차.
- 그 뒤 `handoff.md`("이 세션이 잇는다")와 `open-session` 3("사람에게 보내 달라")의 지시가 갈렸다(열린 항목이 이미 처방) → `handoff-failed-open-asks-to-send-leftover` 8회차.
- 프로브가 재려는 상황이 났는지 단언하지 않은 회차를 측정으로 셌다(로그 줄 0개 통과는 셀프 리뷰 표준 축 Major, 멈춘 상태 미단언은 PR 직전 CLI Minor). 같은 셀프 리뷰가 잡은 "README가 단언보다 셌다"도 같은 건으로 셌다. 구현 때 실리는 `probes.md`를 어겨 리뷰가 잡은 사건 → `probe-missing-situation-mark`(`0223`의 5회차). 회차 5라 다음 chore의 대상이고, 제품 PR에는 훅 변경을 싣지 않았다.
- `wait_ci`가 `gh` 시간 초과 세 번으로 멈췄다(사건 하나, 더하는 것) → `wait-ci-gh-timeout-stops-wait`(만료한 `0372`의 2회차).

기각:

- 윈도에서만 실패하는 시험 둘(티켓 03·10의 것)을 첫 세션이 고쳤는데 `#889`가 같은 고침을 먼저 병합했다. 그 사건은 `windows-only-red-test-reaches-dev`가 이미 2회차로 센다.
- 큰 heredoc 거부, 스크래치 프로브를 쓰기 전 `probes.md`를 읽게 한 훅의 차단: 기존 가드가 제 몫을 했다.
- CodeRabbit 리뷰 한도: 규약이 이미 다룬다.
- `docker events --until`에 미래 시각을 줘 끝나지 않는 대기를 띄웠다(TaskStop으로 멈췄다): 한 번의 실수이고 막을 자리가 서지 않는다.

일지에만: 프로브 실행 중에 다른 프로젝트의 `rag-release01-test-postgres-1`이 없어졌다("PR 직전 리뷰" 절). 프로브의 `down`은 자기 두 프로젝트에만 가므로 다른 세션이 내린 것으로 본다(어림).

만료: `push-claims-list-missed-new-history-title`, `run-checks-help-starts-full-run`(ADR 0036).

병합을 앞두고 더한 사건: `dev`의 윈도 전용 빨강(위 "봇 회차" 절) → `windows-only-red-test-reaches-dev` 3회차. 부하에서만 빨간 시간 시험 둘은 대기열 306(ADR 0036)대로 일지에만 적었다.

회차를 더한 두 항목(`open-session-env-button-not-found`, `handoff-failed-open-asks-to-send-leftover`)은 나란히 도는 워크트리 `open-session-env-menu-and-button`도 고치고 있다(`tools/sibling_overlap.py`가 찍었다). 나중에 병합하는 쪽에서 승인 줄이 충돌할 수 있다.

## 다음

- 통합 배포(deploy-package)에서 06(`#899`)과 08(`#894`)이 그사이 병합됐다. 남은 티켓은 12(안내)와 13~16이다.
- 그 두 PR이 `manage.sh`와 `test_manage.py`를 함께 고쳐 이 PR이 `dev`와 충돌했고, 이 브랜치에 `origin/dev`를 합쳐 풀었다. 충돌은 모두 양쪽이 같은 자리에 각자 더한 것이라(쓰임새 글, 하위 명령 갈래, 가짜 docker의 `ps`, 시험의 환경 값과 사례) 둘 다 남겼다. 멈춰 있던 반영 커밋은 내가 띄운 것이라 멈추고 병합 커밋 하나에 함께 실었다.
- 합친 뒤 `manage.sh` 시험 셋(`test_manage.py`, `test_manage_search.py`, `test_manage_offline.py`)을 돌리며 고친 것은 둘이고, 고친 뒤 387개가 통과했다.
  - git이 충돌 표시 없이 가짜 docker의 `case`에 `run)` 갈래를 둘 남겨, 뒤의 갈래(`#899`·`#894`)가 죽어 있었다. 하나로 합쳤다.
  - `#899`의 `setup` 시험들은 `dev`의 시험과 `dev`의 `manage.sh`를 그대로 써도 이 PC에서 빨갰다(손으로 봤다). 가짜 docker가 돌린 윈도 파이썬이 줄 끝에 `\r`를 붙여 `manage.sh`가 `ok\r`를 읽었고, `\r`만 지우면 지났다. CI는 리눅스라 지나갔다. 가짜가 컨테이너처럼 `\r` 없이 답하게 고쳤고 제품 코드와 단언은 바꾸지 않았다.
- 병합 커밋의 첫 pre-commit은 `web-verify`만 빨갰다(`pytest`와 나머지는 통과). Vite가 실행 도중 의존성을 다시 최적화해 다시 불러왔고 시험 파일 47개가 불려 오지 못했다(5,485개 통과, 1개 건너뜀). 코드를 고치지 않고 커밋을 다시 친다. 대기열 `vite-reoptimizes-new-dependency-after-merge`와 같은 일이다. 그 항목에는 회차를 더하지 않았다. 그사이 병합된 `#902`가 같은 승인 줄에 7회차를 적어 충돌했고, 이 사건은 그다음 회차에 해당한다. 항목은 이미 반영 기준인 5회차를 넘었다.
- 두 번째 시도는 `web-verify`를 지나고 `pytest` 하나로 막혔다(12,064개 통과, 1,873초). `tests/test_backup_schedule_watcher.py`의 `test_때가_되면_백업이_만들어지고_다음_실행이_그다음_때로_옮겨진다`가 `settled()`의 기다림에서 `TimeoutError`였다. CPU는 100%였고, 그 파일만 다시 돌리자 19개가 모두 통과했다. 대기열 306과 같은 종류라 일지에만 적고 커밋을 다시 친다.
- 남긴 위험: 지원하는 최소 판인 Compose 2.20.2에서는 돌려 보지 않았다(이 PC에 실행 파일이 없다).
