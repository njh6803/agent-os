# 2026-12-28 (16:53) 두 묶음이 검사 기계 한 대에 함께 오르는지 잰다 (deploy-package 01)

브랜치 `feature/01-measure-both-bundles-on-ci-runner`, 클라우드 세션의 새 클론 `/home/user/agent-os`, 기준 `origin/dev` `b106c0e1`.

## 사용자 프롬프트

첫 메시지는 사람이 친 말이 아니라 이 세션을 연 클라우드 세션이 보낸 지시문이다. 글자 그대로 옮기되 모델을 적은 한 줄은 뺐다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/01-measure-both-bundles-on-ci-runner.md
>
> 다음 작업: .scratch/deploy-package/issues/01-measure-both-bundles-on-ci-runner.md. 두 묶음이 GitHub의 검사 기계 한 대에 함께 오르는지 잰다
> 다음 단계: 구현
> 어디서: 새 세션. 클라우드 세션이라 새 클론에서 바로 시작하고 워크트리는 만들지 않는다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/01-measure-both-bundles-on-ci-runner.md
> 브랜치: feature/01-measure-both-bundles-on-ci-runner
> 읽을 것: docs/journal/2026-12-28-1515-deploy-package-tickets.md의 "다음"
> 이어받을 상태: 사용자가 2026-12-28에 클라우드 세션 "클라우드 세션 작업 확인"에서 이 티켓의 세션을 열라고 했다
> 확인할 선행 조건: 클라우드의 커밋 전 검사 고침(PR #797)은 2026-12-28 16:21(한국 시각)에 아직 열려 있었다. 병합됐는지 보고, 아직이면 이 컨테이너에서 pre-commit이 초록이 되지 않을 수 있다(대기열 cloud-session-precommit-needs-node24-and-test-database). 검사를 건너뛰는 승인은 이 세션 몫으로 받지 않았으니, 필요하면 돌려 본 결과와 함께 사용자에게 묻는다. PR #797의 파일은 건드리지 않는다
> 이번 요청 범위: PR과 병합까지. 임시 CI 잡은 티켓대로 병합 전에 뺀다. 두 묶음이 오르지 않으면 티켓대로 멈추고 사용자에게 묻는다

## 시작 전 확인

- PR #797은 구현을 시작할 때 열려 있었고, 커밋 앞에서 다시 보니 `dev`에 병합돼 있었다(`gh api repos/njh6803/agent-os/pulls/797`). 브랜치에 커밋이 없어 `dev`(`8311840f`)를 fast-forward로 받았다.
- 이 세션은 그 병합 전에 시작해 시작 훅의 새 단계가 돌지 않았다. 같은 준비를 손으로 했다. Docker 데몬을 띄우고 시험 데이터베이스를 켰으며, `PATH`에 Node 24를 앞세우고 `CHROMIUM_HEADLESS_SHELL=playwright`를 두었다. 검사는 건너뛰지 않는다.

## 한 일

- 측정 스크립트 `.scratch/deploy-package/probes/joint_runner/probe.py`와 그 폴더의 `README.md`, 프로브 표의 한 줄.
- 임시 워크플로 `.github/workflows/measure-joint-runner.yml`. `ci.yml`은 건드리지 않아, 필수 검사 `verify`의 판정은 그대로다. 병합 전에 지운다.
- 스크립트 전체는 여기서 돌리지 않았다. 환경 변수 파일을 만드는 단계는 이 세션의 권한 규칙 밖이고, 임베딩 모델을 받는 곳(huggingface.co)도 여기서 막혀 있다. 도우미 함수는 작은 컨테이너 둘로 따로 대 봤다. 이 컨테이너는 cgroup v1이라 `memory.peak`는 읽히지 않았다.

## 셀프 리뷰

`/code-review`로 두 축을 돌렸다. 범위는 base `b106c0e1`, 고친 파일 2개, 커밋 0, 미추적 3개다. Critical은 없었다. 표준 축이 결함 5개와 판단 항목 6개를, 명세 축이 빠진 것 1개와 틀려 보이는 것 6개를 냈다. 겹치는 것이 있다.

고친 것:

- `docker events`의 oom 검사는 데몬이 최근 사건만 보관해 쓸모가 없었다(두 축). 커널의 `oom_kill` 수(`/proc/vmstat`)로 바꿨다. 메모리 한도 32MiB의 컨테이너를 죽여 그 수가 0에서 1로 느는 것을 손으로 봤다.
- 임베딩 서버가 일하는 동안의 메모리를 따로 볼 수 없었다(명세 축). 단계마다의 컨테이너별 최고를 표와 JSON에 싣는다.
- 묶음을 채우는 단계의 표지가 채운 파일을 보지 않았다(표준 축). 채운 파일을 보게 했다.
- 메모리나 디스크가 모자라 도중에 멈추면 "결론 없음"이 됐다(두 축). 그때는 "오르지 않는다"로 낸다.
- "같은 값을 JSON 으로도 쓴다"는 거짓이었다(표준 축). 기계의 사양과 판, 끝 표본, 결론, 디스크 표를 JSON에 싣는다.
- `README.md`의 "병합 전에 지웠다"가 아직 일어나지 않은 일이었다(두 축).
- 다시 돌리는 법의 맨 `python3`, 못 보는 것에 빠진 `reranker`와 모델 캐시, 문턱 5GiB의 근거, 표본 간격의 서술("2초마다"), 프로브 표의 `sudo`와 빈 포트를 고쳤다.
- `docker stats`가 실패하면 디스크 표본까지 버려졌다. 따로 남긴다.
- 표준 축의 판단 항목 가운데 불리언 플래그(`check=`), `try/finally` 몸통, 컨테이너 상태의 `dict`는 함수를 나누고 데이터클래스를 두어 고쳤다.
- 반영 뒤에 대 보다가 `memory.peak`의 경로가 cgroup 드라이버마다 다른 것을 보고 두 경로를 모두 보게 했다.

남긴 것:

- `report()`가 찍으면서 값도 낸다(표준 축, 판단 항목). 한 번 돌고 버리는 측정이라 나누지 않았다.
- 프로브 표의 "근거로 드는 곳"이 가리키는 명세의 절은 아직 이 프로브의 이름을 들지 않는다(표준 축). 결과를 옮길 때 적는다.

다시 돌린 명령: `ruff check`와 `ruff format --check`, 사본을 떠서 친 `pyright`가 0이었다(점으로 시작하는 폴더는 pyright가 보지 않는다). 나머지는 커밋의 pre-commit으로 갈음한다. 그 커밋(`2eb8d718`)의 pre-commit은 모두 통과했다(pytest 925초, web-verify 415초).

## PR 직전 보안 리뷰 (`/security-review`, 커밋 `2eb8d718`)

CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다(`which coderabbit`이 아무것도 내지 않았다). 첫 시도는 클론에 `origin/HEAD`가 없어 실패했고, `git remote set-head origin dev` 뒤에 돌았다(대기열 `cloud-clone-has-no-origin-head`). 확신이 높은 HIGH·MEDIUM 지적은 없다. 서브태스크가 워크플로와 `probe.py`를 읽어 낸 결과이고 명령은 돌리지 않았다.

## PR 직전 버그·성능 리뷰 (`bug-perf-review`, 커밋 `2eb8d718`)

Major 1건(유효), 오탐으로 거른 것 3건이다.

- 고쳤다(Major): 메모리와 상관없는 재시작도 "메모리:" 실패로 세어, 내려받기 오류로 한 번 다시 뜬 것만으로 "오르지 않는다(메모리나 디스크가 모자랐다)"가 날 수 있었다. "메모리:"는 `OOMKilled`와 커널의 `oom_kill` 수에만 붙이고, 재시작은 "상태:"로 적는다. 다시 뜬 컨테이너는 지금 건강해도 로그를 찍는다. 기준의 글도 같이 옮겼다. 기준을 고친 것은 어디서도 돌리기 전이다.
