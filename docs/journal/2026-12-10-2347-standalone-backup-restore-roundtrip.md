# 2026-12-10 (23:47) 단독 배포 e2e의 백업·복원 왕복 (ops-backup-upgrade 14)

브랜치 `feature/14-standalone-backup-restore-roundtrip`, 워크트리 `.claude/worktrees/14-standalone-backup-restore-roundtrip`(기준 `origin/dev`). 모델 Sonnet 5.5 / high. 세션 제목 `feature/14-standalone-backup-restore-roundtrip`(인계하며 `(인계함)`을 붙인다).

## 사용자 프롬프트

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: .scratch/ops-backup-upgrade/issues/14-standalone-backup-restore-roundtrip.md

지시문의 결정 부분은 다음과 같다. 다음 작업은 단독 배포 e2e에 백업을 서버 밖으로 꺼내고 볼륨이 없는 새 배치에 넣어 복원하는 왕복을 더하는 일이고, 다음 단계는 구현이다. 브랜치는 `feature/14-standalone-backup-restore-roundtrip`, 모델은 Sonnet 5.5 / high, 나란히 여는 2 중 1이며 다른 티켓은 `16-agent-os-restore-same-gaps.md`(별도 세션이 `feature/16-agent-os-restore-same-gaps`에서 진행)다. 이번 요청 범위는 "PR과 병합까지"이고 병합은 워크트리 사본의 `merge.md` "워크트리에서 병합할 때"를 따른다.

## 만든 것

`web/packages/e2e-standalone`에 왕복 사례 하나를 더했다.

- `e2e/backups.ts`(순수 도우미): `createdBackupName`(출력에서 `백업을 만들었다: <이름>`의 이름을 뽑고, 줄이 없거나 이름이 경로 조각이면 던진다), `sha256Of`, 컨테이너 안에서 도는 탐침 두 개(`SERVE_PROBE`는 로그인 뒤 경로마다 GET, `WIDGET_PROBE`는 `/widget-settings/<이름>` 읽기).
- `e2e/backups.test.ts`: 위 도우미의 vitest 5개(통과).
- `e2e/backup-restore.e2e.ts`: 흐름은 다음과 같다. 원래 배치에서 위젯 사이트를 넣고 echo 에이전트로 실행 하나를 만든다. 계정·실행 목록·트레이스 상세·위젯 설정을 `before`로 찍는다. 두 쪽(`agent-os backup create`, `widget-admin backup create`)을 티켓의 꼴 그대로(폴더 인자를 모두 줌) 돌린다. `docker compose cp`로 호스트 임시 폴더에 꺼낸다. 다른 프로젝트 이름(`<원래>-restore`)에 볼륨이 하나도 없는 것을 `docker volume ls --filter label=com.docker.compose.project`로 확인한다. 데이터베이스 둘만 띄운다. 넣기 명령(`-T --entrypoint sh serve -c 'set -C; cat > …' < 파일`)으로 넣고 `stat -c %u:%g`가 `10001:10001`인지, 같은 이름으로 한 번 더 넣으면 0이 아닌 코드이면서 sha256이 그대로인지, `rm`으로 지운 뒤 다시 넣으면 sha256이 꺼낸 파일과 같은지 본다. 두 쪽을 `-T --yes`로 복원하고(출력에 `복원했다`) `serve`와 `widget-admin`을 띄운다. 같은 계정으로 로그인되고 `after` 스냅샷이 `before`와 같은지 본다. 실패하면 새 배치의 로그를 `compose-restore-at-failure.log`로 남기고 끝에는 `down --volumes`와 호스트 임시 폴더를 지운다.
- `e2e/docker.ts`: `Compose.call`이 표준 입력(`input`)을 받게 했다(넣기 명령이 `<` 리다이렉트를 쓰기 때문).
- 새 배치는 프록시를 띄우지 않는다(원래 배치가 80·443·3000·8443을 쥐고 있다). 그래서 serve와 widget-admin 컨테이너 안에서 파이썬 `urllib` 탐침으로 읽는다. 로그인은 `POST /auth/login`(204)이고 쿠키가 `Secure`라 `Cookie` 헤더를 직접 조립한다.

## 번복하거나 고친 것(제품 결함 하나를 발견했다)

첫 e2e에서 복원이 `덤프를 읽지 못했다(FileNotFoundError)`로 실패했다. 원인은 `_pipe_restore`가 오류 글을 받으려고 `tempfile.TemporaryFile()`을 기본 임시 폴더에 만든다는 점이다. 서비스 컨테이너의 루트가 읽기 전용이라 쓸 수 있는 기본 임시 폴더가 없어서 복원 명령이 실제 배포 이미지에서는 돌 수 없었다. 단위 시험은 임시 폴더가 있는 호스트에서만 돌아 이를 잡지 못했다.

- 회귀 시험을 먼저 썼다: `tests/test_backup_restore_command.py::test_쓸_수_있는_기본_임시_폴더가_없어도_복원한다`와 위젯 쪽 `tests/widget_admin/test_restore_command.py`의 같은 이름 시험(`tempfile.tempdir`을 없는 폴더로 돌린다). 고치기 전에 빨강을 확인했다.
- 고침: `src/agent_os/adapters/backups.py`와 `widget-admin/src/widget_admin/backups.py`의 `_pipe_restore`에서 오류 글 임시 파일 둘을 `tempfile.TemporaryFile(dir=self._directory)`(백업 폴더, 쓸 수 있는 볼륨)로 옮겼다. 만들기의 덤프 임시 파일이 이미 같은 방식이다.
- 고친 뒤 복원 시험 101개가 통과했고 e2e도 통과했다.

고치지 않고 남긴 것: 바깥 `except OSError`가 임시 파일을 못 만든 실패까지 "덤프를 읽지 못했다"로 표시한다. 이번 결함이 처음에 오표시로 보인 까닭이다. 일지 "다음" 후보로 둔다(작은 일이라 이 티켓에서 넓히지 않았다).

## 검증(PR 전까지의 결과)

- `uv run python tools/run_checks.py` 통과(셀프 리뷰 전 상태).
- 단독 배포 e2e 전체 32개 통과, 6.3분(왕복 사례 1.9분). CI의 `e2e-standalone` 잡은 main으로 가는 PR에서만 돌므로 로컬 결과가 이 PR의 근거다.
- 알려진 한계: 이 PC는 윈도라 호스트 파일의 `chmodSync(0o600)`이 실제로 걸리지 않는다. 운영자 계정(uid 1000)의 600 파일이 표준 입력 꼴로 uid 10001 소유가 되는지는 티켓 15가 리눅스 셸에서 본다(티켓 14 본문에 적었다).
- 이 PC에서 e2e가 포트 443·8443을 다른 세션의 `rag-engine-e2e-*` 컨테이너가 쥐고 있어 한 번 시작 단계에서 실패했다. 그 컨테이너가 사라질 때까지 기다렸다가 다시 돌려 통과했다.

## 셀프 리뷰 뒤 검증 (인계받은 세션)

- 왕복 사례를 리뷰 반영 뒤에 다시 쳤다(`pnpm -C web/packages/e2e-standalone exec playwright test -g "두 쪽을 서버 명령으로 백업해"`의 출력): `1 passed (4.3m)`, 사례 본체 2.4분. 두 번째 넣기의 `File exists`와 종료 코드 2 단언이 이 이미지에서 맞았다(그 출력의 통과가 근거다). 전체 32개를 다시 치지는 않았다. 리뷰 반영이 e2e 한 파일의 단언 한 줄과 도우미 독스트링, 제품 코드의 주석뿐이라서다. 전체 32개 통과는 위 "검증(PR 전까지의 결과)"의 인계 전 결과다.
- 포트 443·8443을 다른 세션의 `rag-engine-e2e-*` 컨테이너가 쥐어, 두 번은 시작 단계에서 실패했다(`호스트의 포트 443, 8443 를 다른 프로세스가 듣고 있다`, 한 번은 검사 직후 `port is already allocated`). 그 컨테이너는 건드리지 않고, 비는 순간을 기다려 다시 쳐서 통과했다.
- `ruff check`와 `ruff format --check`는 초록이고 `e2e/backups.test.ts`는 8개 통과다(출력으로 본 것). 나머지 검증 명령은 커밋의 pre-commit이 갈음한다.

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 `handoff.md`대로 새 세션에 넘겼고, 새 세션이 셀프 리뷰부터 병합 준비까지 이었다. 커밋하지 않은 변경(수정 6개, 미추적 3개)이 워크트리에 있다. 티켓 14는 `in-progress`이고 검증 두 칸이 비어 있다. 새 세션이 할 일: `/code-review`(고정점 `git merge-base origin/dev HEAD`, 미추적 `backups.ts`·`backups.test.ts`·`backup-restore.e2e.ts` 포함) → 티켓 `done` + `uv run python tools/plan_table.py` → 이 일지 마무리 → 커밋(`git branch --show-current`, `tools/sibling_overlap.py` 먼저) → PR → 병합. 이 티켓은 기능의 마지막이 아니므로(15, 16이 남음) `**끝:**` 줄과 기능 단락은 더하지 않는다.

## 셀프 리뷰 (인계받은 세션, 고정점 `65f00b44a`)

범위: base `65f00b44a`, 수정 6개, 미추적 4개(일지 포함), 커밋 0개. 표준 축은 sonnet·high, 명세 축은 본 세션의 모델로 돌렸다.

표준 축 보고(Critical·Major 없음)와 판정:

- Minor, 고쳤다. `backups.test.ts`의 경로 조각 사례가 `toThrow(/이름/u)`라 "줄이 없다" 메시지에도 맞아 이름 검사가 깨져도 초록이었다. 메시지를 `백업 이름이 파일 이름 하나가 아니다`로 못 박고 `a/b`, `a..b`, `-rf` 사례를 더해 `test.each`로 바꿨다. vitest 8개 통과.
- Minor, 고쳤다. `putAndCheck`의 두 번째 넣기가 `code !== 0`만 봤다. 명세(`spec.md` 253행)가 같은 이미지에서 잰 `File exists`와 종료 코드 2를 단언하도록 바꿨다. 이 단언은 e2e를 다시 돌려 확인한다(아래 검증).
- Minor, 고쳤다. `createdBackupName` 독스트링이 두 던짐 모두 출력을 싣는다고 적었으나 둘째는 이름만 싣는다. 독스트링을 맞췄다.
- 사실 문장, 근거를 열고 고쳤다. 두 `_pipe_restore` 주석이 읽기 전용 루트의 컨테이너에는 쓸 수 있는 기본 임시 폴더가 없다고 일반 문장으로 단정했는데, 그것은 compose에서 읽은 것이었다. `deploy/standalone/compose.yaml`을 다시 열어 serve는 `read_only: true`에 tmpfs가 `/home/agentos`뿐이고 widget-admin은 `read_only: true`에 tmpfs가 없는 것을 확인하고(컨테이너 안에서 잰 것은 아니다), 주석을 "단독 배포의 compose는 … 루트를 읽기 전용으로 두고 …"로 바꿨다. 줄 길이는 `tools/rewrap_comments.py`로 감았다.
- 남긴다(Nit·Minor). 왕복 사례 본문이 약 140줄로 길다(`// 1.`~`// 7.` 단계 주석). 단계 함수로 뽑으면 이 티켓의 범위를 넘는 정리이고 e2e 한 사례의 직선 흐름이라 읽기에 문제가 없어 두었다. `fresh()`·`original()`·`runOk` 이름도 Nit라 두었다.
명세 축 보고(본 세션의 모델)와 판정: 빠진 요구는 없다. e2e가 티켓의 요구 다섯을 하나씩 단언한다고 보고했다(코드를 읽은 판정이다). 제품 수정은 이 e2e가 수락이라 범위 안으로 봤고, 티켓에 기록이 없다는 지적을 받아 티켓에 `왕복이 드러낸 결함` 절을 더했다(고쳤다). 티켓 16과 같은 `_pipe_restore`의 `with` 줄 근처에서 겹칠 수 있다는 지적은 병합 충돌이라 커밋 전에 `tools/sibling_overlap.py`로 보고 뒤에 병합하는 쪽이 푼다. e2e가 `run`에 `-T`를 다는 것은 티켓의 명령 꼴에 `-T`가 없어서 달라 보이나, 비TTY에 필요하고 명세 프로브도 늘 `-T`를 줬다고 해서 그대로 둔다. 수치는 보고가 코드로 맞춘 값이다: 복원 시험 101개는 `pytest --collect-only`, 단독 배포 e2e 32개는 `*.e2e.ts`의 31+1.

- 일지의 "복원 시험 101개"와 "6.3분" 같은 수는 코드로 확인되지 않는 실행 결과다(표준 축 지적). 실행 출력에서 나온 값이라 그대로 두되 아래 검증 절에서 다시 잰 값으로 갱신한다.

## 커밋 뒤 인계 (두 번째 인계)

셀프 리뷰 반영과 커밋(`56e828174`, pre-commit 전부 통과)을 마친 뒤 컨텍스트가 문턱을 다시 넘어 `커밋 뒤` 경계에서 한 번 더 새 세션에 넘긴다. 아직 푸시하지 않았고 PR이 없다. 이 일지에 커밋하지 않은 수정이 남는다(셀프 리뷰 뒤 검증 절, 이 절, 인용 따옴표 정리). 새 세션이 이어 쓰고 따로 커밋한다.

반영으로 새로 쓴 사실 문장은 PR 직전 리뷰(`bug-perf-review`나 `coderabbit-review`)의 브리프에 밀 주장으로 나열한다. 원문은 다음과 같다. 근거는 `deploy/standalone/compose.yaml`을 읽은 것이고 컨테이너 안에서 잰 것이 아니다.

- `src/agent_os/adapters/backups.py`의 `_pipe_restore` 주석: 단독 배포의 compose는 serve의 루트를 읽기 전용으로 두고 tmpfs를 `/home/agentos`에만 달아 기본 임시 폴더에 쓸 수 없는 반면, 백업 폴더는 이 명령이 쓸 수 있어야 하는 볼륨이다.
- `widget-admin/src/widget_admin/backups.py`의 `_pipe_restore` 주석: 단독 배포의 compose는 위젯 관리 서버의 루트를 읽기 전용으로 두고 tmpfs를 달지 않아 기본 임시 폴더에 쓸 수 없는 반면, 백업 폴더는 이 명령이 쓸 수 있어야 하는 볼륨이다.
- 티켓 14의 `왕복이 드러낸 결함` 절: serve는 tmpfs가 `/home/agentos`뿐이고 widget-admin은 tmpfs가 없다고 적었다(같은 근거).

open-session을 부른다 2026-12-10T15:40:51Z

(아래는 앞 세션이 첫 인계 때 적은 줄이다)
open-session을 부른다 2026-12-10T14:48:17Z

PR 직전 리뷰에 밀 주장(이 세션이 쓴 사실 문장): 위 "고침" 항의 "서비스 컨테이너의 루트가 읽기 전용이고 `/tmp`가 없어서"는 e2e 실패 로그(`FileNotFoundError`)와 compose 파일(`read_only: true`)에서 읽은 것이고, 컨테이너 안에서 `/tmp`가 없는지는 직접 재지 않았다.

## PR 직전 리뷰 (세 번째 세션, 2026-12-11)

`coderabbit-review` 서브에이전트가 `Seat: not assigned`(`Plan: Free`)인데도 CLI를 끝까지 돌려(`review_completed`) 지적 1건을 냈고, 에이전트가 직접 읽고 본 것을 더해 아래로 트리아지했다. Critical·Major는 없다. 에이전트가 밀 주장 셋(두 `_pipe_restore` 주석과 티켓 14의 `왕복이 드러낸 결함` 절)을 compose와 Dockerfile과 코드로 맞춰 보고 맞다고 했다(컨테이너 안에서 잰 것은 아니고 읽은 것이다). 임시 파일을 백업 폴더로 옮긴 부작용(목록에 비침, 남음)은 없다고 보고했다. 리눅스에서 `TemporaryFile(dir=…)`은 `O_TMPFILE`을 써 이름이 없고, 못 쓰는 파일시스템에서도 만든 직후 지워 이름이 `_ENDINGS`로 끝나지 않는다는 근거이며 읽은 것이다.

- 유효, 고쳤다. 일지의 `/tmp가 없어서`는 직접 재지 않은 사실이라 "쓸 수 있는 기본 임시 폴더가 없어서"로 바꿨다.
- 유효, 고쳤다. 새 회귀 시험 둘이 복원 뒤 백업 폴더 목록이 복원 전과 같다는 단언을 더했다(점으로 시작하는 잠금 파일은 뺀다). 시험 둘 통과.
- 유효, 고쳤다. 왕복 사례의 제한 시간이 `up --wait` 상한(420초) 한 번에 맞춰져 최악의 경우 둘의 합에 모자랐다. `2 * UP_WAIT_SECONDS + 300`초로 늘렸다.
- 유효, 고쳤다. `finally`에서 `down`이 실패해도 초록이던 것을, 본문이 성공했을 때만 던지고 본문이 이미 실패했으면 원래 오류를 덮지 않도록 알리기만 하게 했다. 이 분기는 실제로 `down`을 실패시켜 본 것이 아니다.
- 보류(Nit). 파일 이름 순서 의존(`deployment.e2e.ts`보다 앞)은 `workers: 1`과 `fullyParallel: false`로 지금 문제가 없다. SQL에 `heading`을 따옴표로 끼우는 곳은 값이 고정 문자열과 `randomBytes` 16진수라 안전하다.

## PR 연 뒤 인계 (세 번째 인계, 2026-12-11)

세 번째 세션이 지시문(`PR과 병합까지`)을 받아 일지를 마무리하고 위 "PR 직전 리뷰" 판정의 수정까지 커밋(`7c21330d4`, pre-commit 통과)한 뒤 푸시하고 PR을 열었다. 컨텍스트가 문턱을 넘은 채 `PR 연 뒤` 경계에 와서 `handoff.md`대로 새 세션에 넘긴다.

- PR: https://github.com/njh6803/agent-os/pull/707 (base `dev`). 열 때의 `headRefOid`는 `7c21330d4d6e9645c4d10b6aa346a30ad62a85a2`이고 열린 직후 `mergeStateStatus`는 `BLOCKED`(검사가 아직 안 돈 것으로 본다. 어림이다).
- 새 세션이 할 일: 첫 `@coderabbitai review` 코멘트(마지막 푸시 뒤), `merge.md` 2(봇 회차), 병합. 이 일지의 마무리는 이미 했으므로 새 세션은 봇 회차에서 고친 것이 있을 때만 일지에 덧붙인다.
- 리뷰 반영 뒤 왕복 e2e를 다시 쳤다. 그 실행(`pnpm -C web/packages/e2e-standalone exec playwright test -g "두 쪽을 서버 명령으로 백업해"`)은 이 세션이 인계하며 멈춰 결과가 없다. 바뀐 분기는 사례 제한 시간과 `finally`의 `down` 실패 처리이고, 타입 검사·eslint·prettier는 통과했다(출력으로 봤다). e2e 재실행은 새 세션이 한다. 포트 443·8443을 다른 세션의 `rag-engine-e2e-*` 컨테이너가 쥐면 시작 단계에서 실패하므로 비는 때에 다시 친다.
- 이 PR의 변경은 로컬 모델 시험의 병합 조건 범위(`operations.md` LLM 테스트)에 들지 않는다고 본다. 변경 경로가 복원 명령 두 곳과 e2e, 시험, 일지, 티켓이라서다. 새 세션이 `merge.md` 3에서 그 범위 목록과 한 번 더 맞대 본다(내가 범위 목록을 열어 대 보지는 않았다).
- 사용자 프롬프트: 이 세션을 연 지시문은 위 "사용자 프롬프트" 절과 같은 티켓의 `PR과 병합까지` 지시문이다. 새로 받은 결정은 없다.

open-session을 부른다 2026-12-10T16:10:48Z

## 봇 회차 (네 번째 세션, 2026-12-11)

- CodeRabbit은 별 10개 미만 저장소라 자동 리뷰가 꺼져 있고(`skip review`), 마지막 푸시 뒤에 `@coderabbitai review` 코멘트로 부를 때만 돈다.
- claude-review 첫 회차(머리 `7c21330d4`): Critical·Major 없음, Nit 하나. `tests/widget_admin/test_restore_command.py`의 새 시험이 백업 폴더 목록을 식으로 두 번 인라인했다. 같은 일을 하는 `Folders.names()`가 이미 있어 그 메서드로 바꿨다(고쳤다. 시험 통과).
- 푸시 `418a8e072`(첫 회차 Nit 반영)의 pre-commit은 815.69초 걸렸고 제목이 73자라 commit-msg 단계에서 한 번 막혀(제목을 줄여 다시 커밋했다) 같은 게이트를 두 번 돌았다. 검사 목록은 출력의 `Passed`로 본 것이다.
- claude-review 둘째 회차(머리 `418a8e0`): "지적 없음". PR 코멘트를 읽은 것이다.
- CodeRabbit: 첫 `@coderabbitai review`는 무료 한도에 걸려 `Review limit reached`(다음 리뷰 14분 뒤)였고 이 푸시는 회차로 세지 않는다. 한도가 풀린 뒤 다시 부르자 끝났고 요약 코멘트에 `No actionable comments were generated`이며 리뷰 범위는 `65f00b44a`부터 `418a8e072`까지다(코멘트를 읽은 것). `wait_ci`는 모든 검사 SUCCESS와 `CodeRabbit: Finished`로 끝났다(출력으로 본 것).
- 왕복 e2e 재실행: 첫 시도는 포트 443·8443을 다른 저장소의 `rag-engine-e2e-*` 컨테이너가 쥐어 시작 단계에서 실패했고(그 컨테이너는 건드리지 않았다), 포트가 빈 뒤 다시 쳐 `1 passed (3.1m)`(사례 1.7분)이었다. Playwright 출력으로 본 것이다. 바뀐 분기(제한 시간, `finally`의 `down` 실패 처리)가 이 실행에서 실제로 `down` 실패를 만든 것은 아니다.
- 로컬 모델 시험: 범위에 든다. 앞 세션 인계는 "변경 경로가 복원 명령 두 곳과 e2e, 시험, 일지, 티켓이라 범위 밖"이라 적고 범위 목록을 열어 대 보지 않았다고 했다. 이 세션이 `git diff --name-only origin/dev HEAD`의 열 경로를 `operations.md` LLM 테스트의 범위와 대 보니 `src/agent_os/adapters/backups.py`가 `adapters/` 전체에 든다(`widget-admin/`은 범위 목록에 없다). `--yes` 없이 쳐 예상 비용(어림 30분 $0.27~$0.59, 최악 90분 $0.81~$1.77, 단가는 2026-11-13에 웹 요약에서 읽은 값)을 사용자에게 보였고, 사용자가 "돌려"라고 답해 `--yes`로 돌렸다.
  - 기록(명령 출력): 시험한 커밋 `418a8e07200864bcbca297193631c9db2ece3113`, 모델 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`과 `openai/gpt-oss-20b`, 엔진 vLLM 0.33.0(이미지 `vllm/vllm-openai:v0.33.0`), GPU A40 한 장에 두 서버를 얹는 공유 배치(RTX A5000·RTX 3090·A40 파드 둘 후보는 재고 없음으로 건너뛰었다), 통과 4, 종료 코드 0, 토큰 합계 6,299(입력 6,191, 출력 108), 모델 호출 4건, 트레이스 2개(트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다), 걸린 시간 837.7초, 시간당 $0.59(가격표 값이고 실제 청구액은 아니다), Terraform 출력에서 가린 것이 있었다. 회차 파일은 `C:\Users\User\.agent-os\llm-local\feature%2F14-standalone-backup-restore-roundtrip\records\round-0001-20261210T173411Z.json`이다. 같은 기록을 PR 코멘트에 옮겼다.
  - 이 일지를 적는 커밋은 범위를 바꾸지 않아 기록이 유효하다. 병합 뒤 `sweep`을 친다.

## 회고

낸 후보 셋. 승인 둘, 기각 하나, 넘김 없음.

- 승인: 앞 세션이 로컬 모델 시험 범위를 맞대 보지 않고 "범위 밖"이라 적었고 이 세션이 변경 경로 대조로 잡았다. 사건은 위 "봇 회차"의 로컬 모델 시험 항이다. 열린 대기열 항목 `llm-local-scope-misread-for-comment-only-change`(같은 실수: 범위를 기억으로 판정)의 승인 줄에 2회차를 더했다. 처방(경로 대조를 `tools/llm_local.py`가 찍는 걸음)은 문턱인 다섯 번째 전이라 반영하지 않는다.
- 승인: 같은 Bash 호출에서 heredoc으로 쓴 메시지 파일을 `git commit -F`에 넘겨 73자 제목이 pre-commit 815.69초 뒤에야 막혔다. 닫힌 0222(3회차)의 같은 사건이라 새 항목 `commit-msg-subject-heredoc-same-command`로 `222의 4회차`로 이었다(처방은 막는 훅 `tools/hook_bash_commit_msg.py`가 같은 호출의 heredoc 본문 첫 줄을 판정하는 것이다. 다섯 번째 전이라 반영하지 않는다).
- 기각: 포트 443·8443을 다른 저장소의 e2e 컨테이너가 쥔 것, Bash 600초 제한을 넘은 pre-commit, CodeRabbit 무료 한도. 앞의 둘은 `CLAUDE.md`와 앞 세션 인계가 이미 적었고, 셋째는 `merge.md` 2가 한도를 회차로 세지 않는다고 이미 적었다(이미 있는 지침).
- 만료: 승인 줄의 가장 늦은 날짜가 2026-11-27 전인 `feature-paragraph-checked-against-plan-not-spec`, `spec-story-missing-from-tickets`, `ticket-step-assumes-one-config`를 닫았다(`tools/queue_open_rows.py`를 로컬과 `--ref origin/dev`로 돌려 양쪽에 든 것이다).

## 다음

이 PR(티켓 14)이 병합되면 같은 기능 `ops-backup-upgrade`에 `ready-for-agent`가 둘 남는다. 15(`15-deploy-guide-backup-restore-upgrade.md`)는 막는 티켓 12와 14가 모두 done이 되어 시작할 수 있다. 16(`16-agent-os-restore-same-gaps.md`)은 PR #706이 이미 열려 도는 중이라 지시문에서 뺀다. 14는 기능의 마지막 티켓이 아니므로 끝 줄과 기능 단락은 더하지 않았다.

- 다음 작업: 티켓 15 구현(`/implement .scratch/ops-backup-upgrade/issues/15-deploy-guide-backup-restore-upgrade.md`).
- 16과 이 PR이 `_pipe_restore` 근처와 `tests/test_backup_restore_command.py`를 함께 고쳐, 나중에 병합되는 쪽에서 글자 충돌이 날 수 있다. 그 쪽이 푼다.
- 이어받을 일: 병합 뒤 `llm_local.py sweep`(남은 서버와 상태 폴더 치우기), 워크트리 병합의 "원격 브랜치" 확인과 주 체크아웃 미갱신 한 줄(`merge.md`).
