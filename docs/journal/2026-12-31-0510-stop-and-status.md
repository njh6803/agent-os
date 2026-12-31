# 일지: 끄기와 상태 보기로 어느 쪽이 문제인지 가른다 (deploy-package 07)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/07-stop-and-status.md
>
> 다음 작업: .scratch/deploy-package/issues/07-stop-and-status.md. 관리 명령의 끄기와 상태 보기
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/07-stop-and-status.md
> 브랜치: feature/07-stop-and-status
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0143-start-both-bundles-joined.md 의 "다음". 나란히 도는 티켓 .scratch/deploy-package/issues/04-setup-env-and-certificates.md, .scratch/deploy-package/issues/10-offline-transfer.md
> 이어받을 상태: 나란히 도는 티켓 04와 10도 deploy/reference/manage.sh 와 tests/tools/test_manage.py 를 고칠 것으로 보인다(어림). 나중에 병합하는 쪽이 dev를 합쳐 푼다. 사용자가 직접 한 지시: "아래 두 작업은 내 PC 세션이 하고 있으니 다음 작업으로 열지 마. 두 PR이 dev에 병합될 때까지 적용하고, 인계할 때 지시문에도 적어 줘. 1. .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md (feature/01-gemma4-new-file-on-24gb-gpu) 2. 대기열 run-checks-out-of-memory-with-parallel-sessions (chore/run-checks-share-memory). tools/run_checks.py를 고치는 다른 대기열 항목도 빼 줘."
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `deploy/reference/manage.sh`: `down`, `status`. 끄기는 Agent OS, 문서 검색 서버 차례로 `docker compose down`만 치고(볼륨과 잇는 네트워크는 남는다), 상태 보기는 컨테이너, 판, 잇는 네트워크, `COMPOSE_FILE` 줄, 결과 표를 찍는다. 둘 다 `.env`의 줄이 아니라 지금 폴더의 모습에서 셈한 `COMPOSE_FILE`을 Compose에 넘긴다(지운 override 파일을 가리키는 옛 줄이 남아도 끄고 볼 수 있게).
- `tests/tools/test_manage.py`: 가짜 docker에 `config --services`, `ps -a -q`, `inspect`, `down`을 더했다. 컨테이너 줄과 네트워크의 이름은 진짜 두 묶음에서 받은 값이다.
- 진짜 Docker 프로브 `.scratch/deploy-package/probes/stop_status_real/`. Engine 29.10.2, Compose 5.8.1과 2.20.2, 리랭커를 켠 회차를 포함해 18회차 모두 측정.
- `up_real` 프로브가 웹 이미지를 짓지 못하게 돼 있었다(Dockerfile이 `--build-context repo=.`을 받게 바뀌었다). 그 한 줄을 고치고 다시 돌렸다(15회차 모두 측정).
- 변이 표에 열을 더했다(`manage_mutations.toml` 5~14). 모두 기대대로 빨강이다.
- 명세 "안내 문서"의 리랭커 줄과 루트 `README.md`의 관리 명령 줄을 맞췄다.
- 티켓의 `Status`를 `in-progress`로 바꾸는 것을 첫 편집으로 하지 않고 셀프 리뷰 직전에 했다(`implement`가 정한 차례와 다르다).

## 셀프 리뷰 (커밋 전 작업 트리, 기점 `125b3a72`, 서브에이전트 둘)

### 명세 축: Major 2, Minor 3, Nit 4

- Major: 상태 보기가 컨테이너 문제를 알릴 때 다음에 칠 명령을 적지 않는다.
- Major: `down`이 Compose의 오류 글을 그대로 내보낸다. `.env`의 닫지 않은 따옴표 같은 오류 글에는 비밀 값이 실린다(리뷰어가 Compose 5.8.1에서 봤다고 보고했다).
- Minor: `restart`도 상태 확인도 없는 서비스는 돌고 있어도 1이다. / 안내하는 `docker compose` 명령이 `.env`의 낡은 `COMPOSE_FILE` 줄을 읽는다. / "네트워크의 컨테이너는 칠 때마다 차례가 다르다"는 주석은 관찰과 다르다.
- Nit: 프로브 README의 "2.20.2에서도 같은지"가 넓다. / 메모리와 모델 크기는 프로브가 찍는 값이 아니다. / 네트워크 없는 `down`을 컨테이너가 없는 때에만 봤다. / 시험 독스트링의 지은 글 목록이 빠졌다.

### 표준 축: Major 3, Minor 4와 냄새, Nit

- Major: 판 번호의 거르기가 `[A-Za-z0-9._+-]+`라 키 꼴의 값(`sk-…`, 16진수, `hunter2`)이 찍혔다. / `down`이 Compose의 오류 글을 낸다(명세 축과 같다). / `.env`의 프로필 줄을 지운 뒤 `down`이 리랭커를 남기고 "내렸습니다"라고 한다.
- Minor: 안내 명령이 `.env`의 낡은 줄을 읽는다. / 상태 보기의 문제 줄에 다음 할 일이 없다. / `print_sorted` 주석의 네트워크 부분이 거짓이다. / 시험 파일의 글 넷.

### 고친 것과 남긴 것

- 판 번호는 숫자 셋으로 시작하는 꼴만 찍는다.
- `down`은 `config -q`를 조용히 먼저 보고, 읽지 못하면 Compose의 글을 내지 않고 칠 명령만 적는다.
- `down`은 `--profile '*'`를 준다. 그냥 `down`이 선택 서비스를 남기고 `--profile '*' down`이 지우는 것은 Compose 2.20.2와 5.8.1에서 작은 프로젝트로 손으로 봤다.
- 상태 보기의 끝에 문제가 난 쪽마다 `docker compose logs` 명령을 적고, 안내하는 명령에는 셈한 `COMPOSE_FILE`을 붙인다.
- 주석과 시험의 글, 프로브 README, 명세의 리랭커 줄을 고쳤다. 프로브에 "프로필 줄을 지우고 컨테이너를 멈춘 채 네트워크를 지운 뒤의 끄기" 회차를 더했다.
- 남긴 것: `up`도 `.env`를 읽지 못한 Compose의 오류 글을 그대로 낸다(티켓 03의 코드라 이 티켓에서 고치지 않았다). `restart`도 상태 확인도 없는 서비스를 override로 더하면 돌고 있어도 문제로 세어진다(주석에 적었다. 두 안내의 override 예시는 서비스를 더하지 않는다). `print_containers`의 찍기와 판정이 한 함수인 것, "== 결과 ==" 표가 셋에 되풀이되는 것은 판단 항목이라 두었다.
- 리뷰를 반영한 판으로 `stop_status_real`을 다시 돌려 19회차 모두 측정이었고, `manage_mutations.toml`의 변이 17개가 모두 기대대로였다(프로브와 `tools/mutate.py`의 출력). 새 회차의 판정식이 `down`의 종료 코드와 남은 컨테이너를 보지 않던 것을 그 뒤에 고쳤다. 고친 판으로 다시 돌리지는 않았고, 그 회차의 출력(종료 0, 컨테이너 21→0)은 고친 식을 만족한다.
- 첫 커밋 시도는 `web-verify`의 시험 9개가 실패해 막혔다(pytest를 포함한 나머지 검사는 통과, 러너의 출력). `web/`은 고치지 않았고 실패는 시간 초과와 그에 딸린 단언이었다. 실패한 파일 8개만 `pnpm -C web exec vitest run`으로 다시 돌려 280개가 통과하는 것을 손으로 봤고, 코드를 고치지 않고 다시 커밋했다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없었다(`command -v coderabbit cr`이 아무것도 내지 않았다). 대체 둘을 돌렸다. 그 앞에 `origin/dev`(#873, #876, #877)를 충돌 없이 합쳤다.

- 보안(`/security-review`, 서브에이전트 하나): High·Medium 지적 0건. 서브에이전트가 diff와 코드를 읽어 판단했고 스크립트나 시험은 돌리지 않았다. 지적이 없어 거르는 단계는 돌리지 않았다. 신뢰도 3/10으로 뺀 것 하나: `.env` 값에 따옴표 없는 `$`가 있으면 `down`의 "변수가 설정되지 않았다" 경고에 값의 일부가 실릴 수 있다는 어림(확인하지 않았다).
  - 보안 밖의 참고: `stop_status_real`의 마지막 회차가 프로젝트를 가리지 않고 Compose 컨테이너를 모두 멈춘다. 유효, 고친다.
- 버그·성능(`bug-perf-review`, 기준 `34b6f9ef`): Critical·Major 0건, Minor 3건, 성능 지적 0건, 오탐 3건. 셋 다 유효로 보고 PR 전에 고친다.
  - override로 더했다가 지운 서비스의 컨테이너를 `down`이 남기고 "내렸습니다"라고 한다(리뷰어가 Compose 5.8.1의 작은 프로젝트에서 `down --profile '*'`를 직접 쳐 봤다고 보고). `--remove-orphans`를 더한다.
  - 프로브의 마지막 회차가 모든 Compose 컨테이너를 멈춘다(보안 리뷰와 같은 지적). `containers()`의 두 프로젝트만 멈추게 고쳤다.
  - 프로브의 리랭커 회차 판정식이 `up`의 종료 코드와 건강함을 보지 않는다. 판정식에 넣고 다시 돌린다.
  - 셋을 고친 판으로 `stop_status_real`을 다시 돌려 19회차 모두 측정이었다(리랭커 회차는 `up` 종료 0과 "건강합니다"까지 본다). 변이 표는 18개가 모두 기대대로였다(프로브와 `tools/mutate.py`의 출력). `--remove-orphans` 없이는 override에서 지운 서비스의 컨테이너가 남고 주면 지워지는 것은 Compose 2.20.2와 5.8.1에서 작은 프로젝트로 손으로 봤다.
