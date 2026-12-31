# 일지: 켜기 명령 하나로 두 묶음이 이어져 뜬다 (deploy-package 03)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 그 뒤 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/03-start-both-bundles-joined.md
>
> 다음 작업: .scratch/deploy-package/issues/03-start-both-bundles-joined.md. 켜기 명령 하나로 문서 검색 서버와 Agent OS 두 묶음이 이어져 뜬다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/03-start-both-bundles-joined.md
> 브랜치: feature/03-start-both-bundles-joined
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/deploy-package/issues/11-build-reference-bundle.md
> 이어받을 상태: 없음. 참고로 dev를 main에 올리는 출시 PR은 이 지시문을 낸 세션이 사용자에게 열지 묻는 중이다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

커밋 전 검사가 도는 중에 사용자가 직접 친 말:

> 아래 두 작업은 내 PC 세션이 하고 있으니 다음 작업으로 열지 마. 두 PR이 dev에 병합될 때까지 적용하고, 인계할 때 지시문에도 적어 줘.
> 1. .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md (feature/01-gemma4-new-file-on-24gb-gpu)
> 2. 대기열 run-checks-out-of-memory-with-parallel-sessions (chore/run-checks-share-memory). tools/run_checks.py를 고치는 다른 대기열 항목도 빼 줘.

## 윈도 확인

티켓의 "맨 먼저 볼 것" 둘은 윈도 개발 PC에서만 볼 수 있는데 이 세션은 리눅스 클라우드였다. `request_computer_folder`로 사용자의 PC `DESKTOP-90PHI3J`의 `project` 폴더를 붙였고 사용자가 허락했다. PC의 저장소는 읽기만 했고 확인은 `%TEMP%\aos-probe-03`에서 했다(Git Bash 4.4.23, git 2.32.0.windows.2, uv 0.10.8). 아래는 모두 손으로 봤다.

- 가짜 `docker`(bash 스크립트)를 `PATH` 앞에 두고 `C:\Program Files\Git\bin\bash.exe`로 스크립트를 부르니, 진짜 `docker.exe`가 `PATH`에 있어도 가짜가 불렸다. 인자(빈칸, `/var/…`, 따옴표가 든 것), 작업 폴더, 표준 입력, 종료 코드, `timeout docker`와 `env docker`가 모두 기록됐다. 빈칸과 한글이 든 폴더에서 돌렸다.
- `shellcheck-py==0.12.0.1`은 `uv sync`로 깔렸고 `shellcheck.exe`가 따옴표 빠진 `rm -r $dir`를 SC2086으로 잡았다. 한글이 든 줄을 지적할 때도 출력이 깨지지 않았다.
- `uv run --no-project --with shellcheck-py==0.12.0.1`의 임시 환경 설치는 두 번 모두 `failed to remove directory …shellcheck_py-0.12.0.1.data … os error 32`(다른 프로세스가 파일을 사용 중)로 끝났다. 저장소는 그 길을 쓰지 않는다(dev 의존성을 `uv sync`로 깐다).

진짜 Docker 확인은 티켓이 적은 PC의 WSL이 아니라 이 클라우드의 리눅스 Docker(Engine 29.10.2)에서 했다. 사용자 PC의 Docker를 건드리지 않으려는 것이고, 티켓의 목적(리눅스의 진짜 Docker)은 같다.

## 한 일

- `deploy/reference/manage.sh`: `up`, `help`. Docker·Compose 최소 판 검사, `.env` 확인, 잇는 네트워크 만들기, 두 `.env`의 `COMPOSE_FILE` 줄 맞추기, 문서 검색 서버와 Agent OS 차례로 띄우기, 결과 표.
- `deploy/reference/join/{agent-os,rag-engine}.yaml`.
- `tests/tools/test_manage.py`(가짜 docker), `tests/tools/test_shellcheck_gate.py`, 변이 표 `.scratch/deploy-package/probes/manage_mutations.toml`(네 변이 모두 빨강).
- `shellcheck-py` 0.12.0.1을 dev 의존성으로 더하고 pre-commit의 `shellcheck` 훅을 뒀다. CI는 pytest의 저장소 상태 시험이 본다. `tech.md`, 헌법 판 3.4.12, `CLAUDE.md`의 게이트 수(스물하나), `operations.md`, 루트 `README.md`를 맞췄다.
- 진짜 Docker 프로브 `.scratch/deploy-package/probes/up_real/`.

## 막힌 것

- `0.1.0-rc.10` 이미지에는 `worker` 명령이 있지만 그 판의 묶음 구성 파일에는 `worker` 서비스가 없어, 잇는 파일을 얹을 수 없었다. 저장소에서 여섯 이미지를 지었다.
- 빌드 컨테이너가 클라우드 프록시의 인증서를 믿지 않아 `uv sync`가 `UnknownIssuer`로 끝났다. 프로브에 `--ca-bundle`을 더해, 제품 Dockerfile은 그대로 두고 임시 사본에만 인증서를 넣었다(대기열 `standalone-e2e-cloud-build-needs-proxy-ca`와 같은 일). 임베딩 서버의 모델 받기는 문서 검색 서버 폴더의 `compose.override.yaml`로 같은 인증서를 믿게 했고, 켜기가 그 파일을 잇는 파일과 함께 실었다.

## 셀프 리뷰

`code-review`를 커밋 전 작업 트리(기점 `ad14b4d`)에 두 서브에이전트로 돌렸다. Critical은 없었다. 명세 축의 Major 하나, 두 축의 Minor와 Nit이 있었다.

고친 것:
- 루트 `README.md`가 `deploy/reference/`에 `rag-engine.lock` 하나만 있다고 적었다(Major).
- 실패 안내: 경로에 따옴표가 없었고, `.env`를 고치지 못해 띄우지 않은 쪽에도 로그를 보라고 했다. 두 갈래를 가르고 시험이 까닭을 본다.
- Ctrl-C: Compose가 스스로 130으로 끝나면 셸이 Agent OS를 이어서 띄웠다. `trap 'exit 130' INT`.
- 심볼릭 링크인 `.env`가 보통 파일로 바뀌었다. 가리키는 파일을 고친다.
- `unset`에 `COMPOSE_ENV_FILES`를 더하고 주석이 지우는 범위를 과장하던 것을 고쳤다.
- 가짜 docker가 표준 입력을 기록한다(명세가 적은 것). 시험 머리말이 지은 글을 실측으로 적던 것, `manage.sh` 주석 둘(coreutils 목록, 아직 없는 상태 보기가 함수를 쓴다는 문장)을 고쳤다.
- Docker에 닿지 못하는 두 갈래의 시험이 같은 낱말만 보던 것을 갈랐다. 프로브의 앞선 점검이 잇는 네트워크가 이미 있는지도 본다.

남긴 것과 까닭:
- `compose.override.yml`(`.yaml`이 아닌 것)은 `COMPOSE_FILE`에 들지 않는다. 명세와 두 안내가 `.yaml`만 쓴다.
- `cp -p`는 root가 아니면 다른 사람의 소유를 옮기지 못한다. `sudo`로 만든 `.env`는 뒤에도 `sudo`로 다룬다는 명세 "처음 채우기 돕기"의 전제 안이다.
- `_bash()`가 `test_release_workflow.py`의 것과 같고 `side_name`과 `side_wait`가 같은 `case`를 쓴다. 둘 다 판단 항목이다.
