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

## 회고

후보 13건: 승인 10(이 세션에서 반영 1), 기각 3, 넘김 0. 마지막 두 줄은 `dev`의 #881을 합칠 때 더했다.

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| `up_real` 프로브의 이미지 빌드가 pilot-release 03 뒤로 실패했다 | 승인(고침, 이 PR에서 반영) | 사건은 첫 `setup_real` 실행의 `repo` 맥락 없음 오류다. 티켓 04에 회고 반영 줄 |
| 카나리아가 띄운 세션들 뒤에 `pre-commit.legacy`가 깔려, 검사가 모두 통과한 커밋이 거절됐다 | 승인(회차) | `concurrent-hook-install-leaves-legacy-hook` 8회차(7회차는 같은 날 `dev`에 먼저 든 다른 세션의 것이다) |
| 요청 코멘트(06:40:53)보다 4초 늦게 건너뜀 체크 런이 생겨 `wait_ci`가 요청이 없다고 끝났다 | 승인(회차) | `wait-ci-request-comment-before-skip-check-run` 6회차(5회차는 `dev`에 먼저 든 answer-eval 17의 것이다). 고침이라 chore가 반영한다 |
| `depth` 8, `limit` 8인 세션에 인계 계기가 커밋과 PR 자리마다 왔다 | 승인(회차) | `handoff-trigger-repeats-at-depth-limit` 12회차(9~11회차는 `dev`에 먼저 든 티켓 07, 10, answer-eval 17의 것이다) |
| 검사가 도는 동안 `dev`가 앞서가 합치고 전체 검사를 다시 돌렸다 | 승인(회차) | `merge-reverify-loops-while-dev-moves` 6회차. 다섯 번째의 물음은 다른 세션이 이미 물어 답을 받았다(그 항목과 일지 2026-12-31-0205-answer-streaming-spec의 라운드 4를 읽었다). 다시 묻지 않는다 |
| 프로브 주석과 README에 `repo` 맥락을 더한 변경을 "티켓 11"로 적었다(실은 pilot-release 03) | 승인(회차) | `source-attributed-to-wrong-document` 5회차. 지침 문장을 더하는 일은 chore가 한다 |
| 덮어쓰는 관리 명령을 깨는 입력으로 재 보지 않아 DER·PKCS#12가 검사를 지났다 | 승인(회차) | 새 항목 `overwrite-script-inputs-not-refuted`(0116의 3회차) |
| 변이 표지를 호출 기록 문구로 골랐다 | 승인(회차) | 새 항목 `mutation-marker-taken-from-call-record`(0290의 2회차) |
| 긴 heredoc, `$?` 체인, 시험 원문에 있는 표지 | 기각 | 있는 훅과 `tools/mutate.py`가 그 자리에서 막거나 알렸다 |
| 커밋이 도는 중에 환경의 Stop 훅이 커밋과 푸시를 시켰다 | 기각 | 이 저장소의 훅이 아니고 손상이 없었다. 도는 커밋을 기다렸다 |
| 명세와 시험 파일을 통째로 읽어 컨텍스트가 60만 토큰을 넘었다 | 기각 | 큰 결과 알림 훅이 이미 알렸다 |
| #881을 합친 커밋의 pre-commit에서 `test_파일럿에서는_인계로_멈추지_않는다`가 빨갰다(1 failed, 11816 passed. 그 파일만 돌리면 63 통과) | 승인(회차) | `rerun-runner-handoff-stop-test-flaky` 4회차 |
| 같은 pre-commit에서 위젯 관리 화면의 초점 시험 하나가 빨갰다(1 failed, 5876 passed. 그 파일만 돌리면 27 통과) | 승인(고침) | 새 항목 `focus-asserted-before-effect-runs`. 이 PR이 바꾸지 않은 앱이라 여기서 고치지 않았다 |

만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`).

## 다음

- PR #882(base `dev`)를 병합한다. 병합은 사용자에게 먼저 묻는다.
- 병합 뒤의 다음 작업은 `next-session`의 결정표로 정한다. 이 티켓이 막던 것은 `.scratch/deploy-package/issues/05-setup-portal-key-and-site-files.md`와 `06-setup-model-server.md`다(둘 다 `ready-for-agent`). 08은 07(PR #883)도 기다린다.
- 05와 06이 `manage.sh`의 `setup`에 옵션과 단계를 더할 때, claude-review가 낸 지적을 그 PR의 리뷰에서 다시 본다. 함수들이 전역 변수(`SECRET`, `ANSWER` 등)로 값을 주고받는 것이다(Minor·Nit, PR #882에서는 고치지 않았다).
- `manage.sh`가 커진 것과 컨테이너 안에서 도는 스크립트(`PLACE_CERTIFICATES`)를 따로 파일로 두자는 지적(셋째 회차 Minor)은 명세 "묶음의 배치"를 바꾸는 일이라, 05·06을 시작하기 전에 볼 제안으로 남긴다.
- 티켓 07(PR #883)과 10(PR #880)은 `dev`에 병합됐고 PR #882에 합쳤다.
- 다음 작업으로 열지 않는 것(사용자 지시. 두 PR이 `dev`에 병합될 때까지): `.scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md`(PR #884, 병합됨), 대기열 `run-checks-out-of-memory-with-parallel-sessions`와 `tools/run_checks.py`를 고치는 다른 대기열 항목. 인계 지시문에도 이 줄을 적는다.
- 이 세션은 `depth` 8, `limit` 8이라 새 세션을 열지 못한다. 다음 지시문은 사용자가 붙여 넣는다.

## 티켓 07(PR #883)을 합친 것

PR #882의 CI가 도는 동안 07이 `dev`에 병합돼 충돌했다. `manage.sh`는 07의 판에 이 브랜치의 `setup`을 얹었다. 07의 `compose_file_line_is`를 남기고, `sync_compose_file`은 그 판정 뒤에 `env_set`으로 쓴다. 시험은 07의 상태 보기 시험과 이 브랜치의 `setup` 시험을 모두 남겼다. `up_real`의 `repo` 맥락은 07도 같은 고침을 해 07의 것을 남겼다.

claude-review 둘째 회차(머리 `7b126a51`)의 지적은 Minor 2, Nit 1이고 Critical·Major는 없었다. `next-session` `merge.md`의 회차 세기대로 고치지 않고 PR 코멘트에 까닭을 남겼다. CodeRabbit은 두 번 모두 무료 리뷰 한도에 걸려 리뷰가 없다. 보안·버그 축은 PR 직전 리뷰가 대신한다.

07을 합친 커밋의 첫 시도는 pytest 하나가 빨갰다(`tests/widget_admin/test_portal_openness.py::test_답이_제한_시간_안에_오지_않으면_확인하지_못함이다`, 1 failed, 11723 passed). 그 파일만 돌리면 19 passed라 코드를 고치지 않고 다시 커밋했다. 부하에서만 빨간 시간 시험(받아들여 닫은 종류)으로 보고 일지에만 적는다.

## 티켓 10(PR #880)을 합친 것

07을 합친 판의 CI가 도는 동안 10이 `dev`에 병합돼 다시 충돌했다. `manage.sh`는 10의 판에 `setup`을 얹었다. serve 이미지는 10의 `TOOL_IMAGE` 하나로 담고, 마운트 원본 경로는 10의 `host_path`를 거친다(윈도 Git Bash의 경로 바꾸기를 10이 껐다). 그 앞의 07 합치기 커밋을 푸시할 때에는 그 사이에 병합된 #884와 겹치는 파일이 없어 `PUSH_BEHIND_OK=1`로 밀었다.
