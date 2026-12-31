# 일지: 처음 채우기 돕기가 두 폴더의 환경 변수와 인증서를 채운다 (deploy-package 04)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/04-setup-env-and-certificates.md
>
> 다음 작업: .scratch/deploy-package/issues/04-setup-env-and-certificates.md. 처음 채우기 돕기(bash manage.sh setup)가 두 폴더의 환경 변수와 인증서를 채운다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 1.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/04-setup-env-and-certificates.md
> 브랜치: feature/04-setup-env-and-certificates
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0143-start-both-bundles-joined.md 의 "다음". 나란히 도는 티켓 .scratch/deploy-package/issues/07-stop-and-status.md, .scratch/deploy-package/issues/10-offline-transfer.md
> 이어받을 상태: 나란히 도는 티켓 07과 10도 deploy/reference/manage.sh 와 tests/tools/test_manage.py 를 고칠 것으로 보인다(어림). 나중에 병합하는 쪽이 dev를 합쳐 푼다. 사용자가 직접 한 지시: "아래 두 작업은 내 PC 세션이 하고 있으니 다음 작업으로 열지 마. 두 PR이 dev에 병합될 때까지 적용하고, 인계할 때 지시문에도 적어 줘. 1. .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md (feature/01-gemma4-new-file-on-24gb-gpu) 2. 대기열 run-checks-out-of-memory-with-parallel-sessions (chore/run-checks-share-memory). tools/run_checks.py를 고치는 다른 대기열 항목도 빼 줘."
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 셀프 리뷰 (`code-review`)

범위는 base `125b3a72`, 커밋 0개, 작업 트리 전체(미추적 파일 포함)다. 두 축 모두 Critical·Major는 없었다. 표준 축은 sonnet·high, 명세 축은 본 세션 모델이다.

고친 것:
- 인증서와 키를 바꿔 주면 개인 키가 두 폴더의 `fullchain.pem`(644)으로 놓이고 쓰던 인증서를 덮었다(명세 축). 컨테이너 안에서 개인 키가 섞였는지와 짝이 맞는지를 먼저 본다. 진짜 Docker 프로브에 두 회차를 더했다.
- `.env`에 남은 다른 포트 값(8443 같은)을 말없이 두었다(명세 축). 값은 두고 알린다.
- `https://…` 같은 손으로 적은 값을 서버 이름으로 받았다(두 축). 서버 이름의 꼴이 아닌 값은 건너뛴다.
- 프로브를 터미널에서 돌리면 `setup`의 물음에서 멈출 수 있었다(명세 축, 코드를 읽었다). `up_real`의 `attempt`가 표준 입력을 막는다.
- `probes/README.md`의 두 줄, "티켓 11"이라 적은 것(`a1e17611`은 pilot-release 03이다), 05 티켓의 따옴표 인용, 컨테이너 안 스크립트의 주석, 시험 머리말, 규칙 `deploy-reference.md`의 죽은 문장, 시험 이름 하나(값을 쓰기 전의 차례는 재지 않는다).
- 냄새: 인증서와 모델 폴더가 같이 쓰는 `run_as_root`, `resolve_image`, `.env` 줄 패턴의 공통 앞부분, 옵션 `case` 하나로 합침. 변이 표의 표지 하나는 호출 기록 문구라 바꿨다.

남긴 것과 까닭:
- 목록 첫 이름이 `localhost`면 서버 이름으로 본다(명세 축). 스크립트는 서버 이름을 맨 앞에 적으므로 운영자가 차례를 손으로 바꿔야 생긴다.
- 손으로 적은 대문자 서버 이름은 그대로 둔다. 운영자가 고친 줄이다.
- `'bash manage.sh setup'` 문구의 반복, `env_set`의 `private`·`keep` 인자, 프로브의 `fill_portal`이 `up_real`과 겹치는 것(05가 걷는다). 판단 항목이다.

## 한 일

- `deploy/reference/manage.sh`에 `setup`(처음 채우기 돕기)을 더했다. 옵션 이름은 `--server-name`, `--tls-cert`, `--tls-key`다. 빠진 값은 화면에서 묻고, 입력이 화면이 아니면 빠진 것을 찍고 2로 끝난다. 두 `.env`를 양식에서 만들고, 비밀 값 넷을 serve 이미지의 `openssl`로 만들며, 인증서를 두 `tls/`에 놓고, 임베딩 모델 폴더를 만든다.
- `.env`를 고치는 길을 `env_set`·`env_get`으로 넓혔다. 켜기의 `sync_compose_file`도 같은 함수를 쓴다.
- `up_real` 프로브의 이미지 빌드에 `repo` 맥락을 더했다. pilot-release 03(`a1e17611`) 뒤로 화면 이미지 넷의 빌드가 그 맥락 없이는 실패했다(실행 출력으로 봤다).
- 명세에 티켓이 더 정한 것을 한 문단 적었고, 05·06 티켓에 넘긴 것을 메모로 적었다.

## 검사

- 시험을 먼저 쓰고 빨강(31 failed, 50 passed)을 본 뒤 구현했다. 리뷰를 반영한 뒤 `tests/tools/test_manage.py`와 `test_shellcheck_gate.py`가 86 passed다.
- 변이 표 `probes/setup_mutations.toml`의 7개가 모두 기대대로였다. `manage_mutations.toml`과 `reference_bundle_mutations.toml`은 원문 확인만 했다.
- 진짜 Docker 프로브 `probes/setup_real/`: 21회차 모두 측정(Engine 29.10.2, Compose 5.8.1).
- 규칙 `deploy-reference.md`를 고쳐 카나리아를 돌렸다: 통과 4, 실패 0.
- 첫 커밋 시도는 검사가 모두 통과했는데 거절됐다. `.git/hooks`에 pre-commit 훅과 같은 내용의 `pre-commit.legacy`가 있어 pre-commit 이 자기를 옛 훅으로 다시 불렀다(출력의 `installed in migration mode`). 파일 시각(05:13:59)이 카나리아의 출력(05:14:05)과 맞아, 동시에 뜬 세션의 시작 훅들이 `pre-commit install`을 겹쳐 친 것으로 어림한다. `uv run pre-commit install -f`로 덮어 다시 커밋했다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없다(`command -v coderabbit cr`이 아무것도 내지 않았다). 대체 둘을 돌린다.

- 보안(`/security-review`, 서브에이전트 하나, 대상은 `2d47edee`와 병합 `fa6d1c14`): HIGH·MEDIUM 지적 0건. 서브에이전트가 `manage.sh`를 읽어 판단했고 아무것도 실행하지 않았다. 지적이 없어 거르는 단계는 돌리지 않았다. 문서 검색 서버의 양식·compose(저장소 밖)와 시험·프로브는 보지 않았다.
- 버그·성능(`bug-perf-review`, 도구 호출 33번): Major 1, Minor 1, 보류 1, 오탐 2. 셋 다 고쳤다.
  - Major: DER 인증서나 키, PKCS#12 파일이 검사를 지나 쓰던 PEM 파일을 덮었다(서브에이전트가 컨테이너 안 스크립트의 경로만 바꿔 호스트 OpenSSL 3.0.13 으로 돌려 봤다). PEM 머리 줄을 본다. 진짜 Docker 프로브에 회차 셋(DER, PKCS#12, 개인 키를 이어 붙인 인증서)을 더해 이미지의 OpenSSL 에서 거절되는 것을 봤다.
  - Minor: 목록에 이미 있는 서버 이름을 주면 그 앞의 다른 이름이 지워졌다. 있는 이름이면 바꾸지 않는다.
  - 보류(Nit): `이름: 값` 꼴이나 BOM 이 붙은 비밀을 없다고 보고 새로 만들 수 있다. `docker compose config`(5.8.1)로 쳐 보니 Compose 가 셋 다 값으로 읽어, 값이 작아 고쳤다.
  - 새 시험 넷은 고치기 전에 빨갛던 것을 봤다(4 failed, 83 passed).
- 리뷰를 반영한 뒤 `tests/tools/test_manage.py`와 `test_shellcheck_gate.py` 90 passed, `setup_real` 24회차 모두 측정, ruff·shellcheck·pyright(시험 파일) 통과.
- `dev`(#873, #877)를 합친 판에서 `tools/run_checks.py`를 띄웠다가, 리뷰를 고치느라 도중에 멈췄다. 전체 검사는 고친 판의 커밋 pre-commit 이 돈다.
- 커밋 `a6965a0b`의 pre-commit 과, `dev`(#876, #879)를 합친 판의 `tools/run_checks.py`(pytest·web-verify·pyright 등)와 `ruff`가 통과했다. 그 뒤 변이 표 둘(`setup_mutations.toml` 7, `manage_mutations.toml` 4)을 모두 돌려 기대대로였다. #879가 ADR 0072를 바꿨다(0077, 0078). 그 일은 뒤 기능(one-login, shared-postgres)의 것이라 이 티켓의 범위는 그대로다(기능 계획의 `Blocked by`를 읽었다).
