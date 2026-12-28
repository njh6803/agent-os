# cloud-session-precommit-needs-node24-and-test-database: 0138의 3회차. 클라우드 세션의 기본 Node가 22판이고 테스트 컨테이너를 띄울 길이 없고 세션이 root로 돌아, 문서만 바꾼 커밋의 pre-commit이 web-verify와 pytest에서 막혔다

**상태:** 닫힘 (.scratch/harness/issues/cloud-session-runs-precommit.md, 2026-12-28, 시작 훅이 Node 24 를 `PATH` 앞에 두고 Docker 데몬을 띄우고 브라우저 판 스위치를 켜며, root 권한에 기대던 시험 셋은 실패를 직접 일으킨다. 설정 스크립트를 claude.ai 에 다시 붙여 넣을 필요는 없다)
**어디로:** `.scratch/harness/cloud-setup.sh`와 클라우드 세션의 시작 훅을 고치는 harness chore(선례는 `tools/hook_session_web_deps.py`): 세션이 치는 명령의 `PATH`에서 Node 24가 앞에 오게 하고, 테스트 컨테이너(Docker 데몬과 고정 이미지)를 세우는 길과 root로 도는 세션에서 권한 시험을 다루는 길을 정한다. 설정 스크립트를 claude.ai의 클라우드 환경에 옮겨 붙이는 일은 사용자가 한다
**승인:** 자체 승인 2026-12-22, 0138의 3회차(고침), 일지 2026-12-22-1236-portal-login-admin-design.md. 0138의 4회차 2026-12-22, 일지 2026-12-22-1551-adr-0064-portal-login-order-pointers.md(다른 클라우드 세션이 마크다운만 바꾼 커밋 둘에서 같은 조건이라 pytest와 web-verify를 건너뛰는 승인을 커밋마다 사용자에게 물었다. 그 세션은 두 검사를 돌려 보지 않았다). 0138의 5회차 2026-12-23, 일지 2026-12-23-0352-public-demo-design.md(문서만 바꾼 설계 커밋에서 같은 조건이라 두 검사를 건너뛰는 승인을 사용자에게 물었다. `docker info`가 종료 코드 1인 것만 보고 두 검사는 돌려 보지 않았다). 0138의 6회차 2026-12-24, 일지 2026-12-24-1024-query-server-in-rag-engine.md(문서만 바꾼 결정 문서 커밋을 앞두고 같은 조건이라 두 검사를 건너뛰는 승인을 사용자에게 물었다. `docker info`가 실패하고 `node --version`이 v22.24.0인 것만 보고 두 검사는 돌려 보지 않았다). 0138의 7회차 2026-12-24, 일지 2026-12-24-1242-deploy-package-design.md. 0138의 8회차 2026-12-28, 일지 2026-12-28-0310-deploy-package-spec.md. ADR 불필요

닫힌 0138(클라우드 세션이 검증 명령을 모두 초록으로 만들 수 없다)을 잇는다. 아래는 2026-12-22의 클라우드 세션이 명령으로 본 것이다.

- 기본 `node`는 `/opt/node22`의 v22.24.0이고 `web/package.json`은 `>=24 <25`를 요구한다. web-verify의 시험 14건이 빨갰다(`URLPattern is not defined` 하나, 60초 제한을 넘긴 스토리 시험 넷, `start.spawn.test.ts` 여섯 등). 컨테이너에는 `/opt/node24`(v24.24.0)도 깔려 있어, `PATH` 앞에 두면 `URLPattern`이 있다.
- Docker 데몬이 떠 있지 않아 러너가 테스트 컨테이너를 띄우지 못했다. `dockerd`를 손으로 띄우면 뜨지만 이미지를 받지 못했다. Docker Hub는 `429 Too Many Requests`, AWS의 공식 미러(`public.ecr.aws/docker/library/postgres`의 같은 digest)는 `Data limit exceeded`였다.
- 컨테이너에 PostgreSQL 16.16이 깔려 있어 시험용 주소(127.0.0.1:25432)로 띄울 수 있었다. 고정해 둔 이미지는 PostgreSQL 18이라 판이 다르다. 그렇게 돌린 pytest는 9997개가 통과하고 112개가 실패했다. 백업과 복원 시험은 데이터베이스 도구를 테스트 컨테이너(`agent-os-test-postgres`) 안에서 돌려, 로컬 PostgreSQL로는 채울 수 없다.
- 세션이 root로 돈다. 쓰기 권한을 뺀 파일이 쓰기를 막는지 보는 시험 셋이 빨갰다(`tests/test_backup_restore_command.py`, `tests/tools/test_rerun_select.py`, `tests/tools/test_rewrap_comments.py`).
- 이 컨테이너(CPU 넷)에서 pytest는 14분에 40%까지 갔다. 한 바퀴의 길이는 열린 `docs-only-commit-precommit-slow-again`이 센다.
