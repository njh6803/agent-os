# 2026-12-15 (21:04) 단독 compose와 프록시에 위젯 관리 화면을 더한다 (portal-admin 티켓 14)

브랜치 `feature/14-compose-and-proxy-widget-admin-ui-port`, 워크트리 `.claude/worktrees/14-compose-and-proxy-widget-admin-ui-port`. 모델 Sonnet 5.5 / high.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: /implement .scratch/portal-admin/issues/14-compose-and-proxy-widget-admin-ui-port.md

범위는 "PR과 병합까지"다. 병합은 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 지시문이 짚은 것은 둘이다. 새 시작 값 셋(`WIDGET_ADMIN_UI_*`)을 운영자에게 내놓으므로 PR 제목의 느낌표와 `docs/release-notes/upgrade/` 원고를 다시 본다. `/operator/` 중계의 인코딩 우회 경로(`%252e%252e` 같은 것)는 compose·프록시 시험에 확인을 더한다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일

- 이미지: `deploy/images/widget-admin-ui.Dockerfile`(와 `.dockerignore`). 위젯 이미지의 선례를 따랐다. 뜰 때 쓰는 경로 목록 사본의 자리(`.next/routes-manifest.json`)를 `/run/agent-os-widget-admin-ui` 안의 링크로 두고, compose가 그 폴더를 메모리 폴더(tmpfs, uid·gid 10001, 0700)로 얹는다. 이미지 목록이 흩어진 자리(`docker-bake.hcl`, `tools/release_ci.py`, `release.yml`, e2e `stack.ts`, 시험, 문서)는 모두 여섯으로 맞췄다.
- compose: `widget-admin-ui` 서비스(호스트 발행 없음, 루트 읽기 전용, `AGENT_OS_CONTAINER_NETWORK=1`, 상류 `http://widget-admin:8100`, 관리 화면·위젯 테스트 페이지 주소는 기본 빈 값, 상태 확인). 프록시는 `${AGENT_OS_WIDGET_ADMIN_ADDRESS:-0.0.0.0}:${AGENT_OS_WIDGET_ADMIN_PORT:-8444}:9444`를 발행한다.
- 프록시: `site.conf`에 컨테이너 안 9444 리스너와 `up_widget_admin_ui`(관리 화면용 리스너와 같은 인증서·머리, 위치는 `/` 하나).
- 사례 표(`tests/fixtures/container_network/cases.json`)에 위젯 관리 화면 칸을 더하고, 루트 `README.md` 두 자리와 폴더 `README.md`, 다른 앱의 머리 주석(관리 화면 `tools/loopback.ts`, 위젯 `tools/start.ts`, 위젯 테스트 페이지 `server/config.ts`, `src/agent_os/main.py`, `widget-admin/src/widget_admin/main.py`, 시험 둘)의 "다섯"을 "여섯"으로 고쳤다.
- 배포 안내(`deploy/standalone/README.md`)와 `.env.example`, 업그레이드 노트 `docs/release-notes/upgrade/widget-admin-ui-port.md`(방화벽, SSH 터널, 같은 이름으로 열기, 환경 변수 넷 표, 오프라인 이미지 이동).
- 헌법 문서 `tech.md`, `operations.md`의 이미지 수, 판 3.1.21 → 3.1.24(`sibling_overlap`이 형제의 가장 높은 판 3.1.23을 알려 그보다 높게 골랐다).
- 단독 배포 e2e: 발행 포트 목록에 8444, 새 시험 넷(아래 "확인한 것").

## 고친 것과 번복한 것

- 첫 e2e 실행이 `widget-admin-ui` 컨테이너의 재시작 되풀이로 `docker compose up`이 unhealthy로 끝났다. 컨테이너 로그가 `EROFS: read-only file system, open '.next/routes-manifest.json'`이었다(이 PC에서 손으로 본 것). 위젯 이미지의 선례(링크와 tmpfs)로 Dockerfile과 compose를 고치고 `tests/tools/test_deploy_guide.py`의 새 시험으로 고정했다.
- 둘째 실행에서 인코딩 우회 시험이 `/operator/%2e%2e/widget-settings/nobody-here`의 본문에 `nobody-here`가 있어 빨갰다. Next가 앱의 404로 막고 그 본문이 경로를 되풀이한 정상 결과였다. 단언을 "본문에 사이트 목록(`"sites"`)과 설정 칸(`"heading"`)이 없다"로 바꾸고, 등록된 사이트 경로(`WIDGET_SITE`)로 우회 시도를 넣어 우회가 닿으면 상태 코드가 갈리게 했다.
- 알림용 시간 제한: `ci.yml` e2e-standalone의 `timeout-minutes`를 20분에서 30분으로 올렸다. 이 PC의 한 바퀴가 14.3분이어서(아래) CI에서 20분에 닿을 수 있고, 이 잡이 시험까지 도는 첫 실행은 main으로 가는 PR이라 거기서 끊기면 판 내기가 막힌다.

## 확인한 것

아래는 이 PC에서 손으로 친 명령의 결과다.

- 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`): 첫 실행은 위 EROFS로 스택이 서지 못했다. 둘째 실행은 `35 passed (11.2m)`, `1 failed`(위 인코딩 시험 단언). 셋째 실행은 `36 passed (14.3m)`(스크래치패드 `e2e-standalone3.log`의 출력을 읽었다). 이 PC에 다른 세션이 함께 돌았을 것이라는 것은 어림이고(`sibling_overlap`이 워크트리 여럿을 알렸다), 이미지 캐시가 따뜻했는지는 재지 못했다.
- 셀프 리뷰 반영 뒤 위젯 관리 화면 사례만(`playwright test -g "위젯 관리 화면"`) 두 번 쳤다. 첫 번째(`e2e-standalone4.log`)는 `docker compose up`이 `container …-portal-1 is unhealthy`로 끝나 시험이 시작되지 못했다. 그때 `ps`에 `portal`(위젯 테스트 페이지)이 `Restarting (1)`이었고 `serve`는 막 뜨는 중(`health: starting`)이었다. 컨테이너가 정리돼 `portal`의 로그는 남기지 못해 원인은 모른다. 이번 변경이 `portal`에 닿은 것은 `web/apps/portal/server/config.ts`의 주석뿐이고(`git diff`로 읽었다), 같은 때 다른 세션의 스택(`agent-os-e2e-30ac5a83`)이 같은 호스트 포트로 올라와 있었으므로 이 PC의 부하나 겹침이라는 어림이다. 그 스택이 내려가고 호스트 포트가 빈 것을 `docker ps`로 보고 다시 치니(`e2e-standalone5.log`) 4건이 통과했다(`4 passed (2.1m)`). 첫 번째의 원인은 확인하지 못했다.
- 새 e2e 사례 넷: 8444에서 화면이 서고 `/operator/me`가 위젯 관리 서버의 401과 `X-Request-Id`와 봉투 `code: "unauthorized"`를 낸다(중계가 상류에 닿았다는 표지). `/internal/`·`/widget-settings/`·`/health`는 앱의 404이고 `X-Request-Id`와 `"code"`가 없다. 인코딩 우회(`%2e%2e`, `%252e%252e`, `..%2f`, `%2e%2e%2f`, `%252e%252e%252f`, `..%5c`, 그리고 등록된 사이트 설정 경로 둘)는 모두 300 이상이고 본문에 `"sites"`·`"heading"`이 없었다. 방문자용 포트(443)에서는 위젯 관리 서버의 `/operator/`와 안쪽 길이 404다(기존 사례). 8444는 방문자용 경로(`/widget`, `/portal/health`)와 관리 화면의 중계(`/api/plugins`)를 열지 않는다(404).
- `uv run pytest -q -n 4 -rfE`(전체): `9941 passed`(28분 10초).
- `uv run ruff check .`, `uv run ruff format --check .`: 통과.
- `tools/check_instructions.py`, `tools/check_notes.py`: 통과(출력 없음).
- `uv run python tools/run_checks.py`(첫 실행): check-notes, check-ticket, lint-imports, zizmor, check-instructions, check-type-escapes, pyright 둘, run-hooks, web-verify(808초)는 통과했다. pytest는 4200초 시간 제한에 닿아 끊겼고(요약 없이 끊겨 어떤 시험이 `F`·`E`였는지는 남지 않았다) 진행 표시의 82~85% 구간에 `F`와 `E`가 여럿 찍혀 있었다(로그를 읽어 본 것이고 개수는 세지 않았다). 변경과 관련된 시험 파일 다섯(543건)만 따로 치니 통과했고(`uv run pytest -q -p no:cacheprovider`에 그 파일 다섯을 주었다. 611초), 같은 전체를 `-n 4 -rfE`로 다시 치니 9941건이 모두 통과했다. 첫 실행의 실패 원인은 이 PC의 부하라는 어림이다. 어떤 시험이었는지 요약이 없어 확인하지 못했고, 부하의 근거는 같은 파일 다섯이 단독으로 611초 걸린 것(평소의 몇 배라고 판단한 어림)뿐이다.

## 셀프 리뷰(`/code-review`)

범위는 base `d0267061e`(`origin/dev`와의 merge-base) 기준 변경 파일 31, 커밋 0, 미추적 3이다. 표준 축(sonnet, high)과 명세 축을 서브에이전트로 나란히 돌렸다. 아래는 보고를 이 세션이 옮기고 직접 연 확인을 덧붙인 것이다.

- **고쳤다 (사실 오류, 둘 다 같은 것을 짚었다).** `CLAUDE.md` 검증 명령의 "호스트의 80·443·3000·8443 포트"에 8444가 빠졌다. `web/packages/e2e-standalone/playwright.config.ts` 머리의 "이미지 다섯", `e2e/stack.ts` 머리의 "저장소에서 다섯을 지어 … (여섯은 …)"가 옛 수였다. `CLAUDE.md`를 고치기 전에 `writing-for-agents`를 불렀고, 표준 축의 지적이 아니라 `CLAUDE.md` 작업 규약 4(옛 표현 잔존 0)가 근거다.
- **고쳤다 (근거 표기).** `ci.yml`의 14.3분에 근거(시험 출력의 `36 passed (14.3m)`를 손으로 읽음)와 이 일지 이름을 달았다. 시험 독스트링의 EROFS도 같다.
- **고쳤다 (사실에 맞지 않는 문장).** `compose.yaml`의 "메모리 제한은 두지 않는다. 위젯과 같은 까닭이다"는 위젯의 측정(뜬 직후의 최고치)을 이 서비스에 옮긴 말이었다. 이 서비스는 재지 않았다고 고쳐 적었다.
- **고쳤다 (명세).** 업그레이드 노트에 방화벽이 처음부터 막는 서버에서 8444를 운영자 주소에만 여는 문장을 더했다(티켓: "방화벽에서 여는 법"). 관리 화면 `tools/loopback.ts`의 "여섯을 함께 고치고"가 위젯 관리 서버를 빠뜨려 이름을 더했다.
- **고쳤다 (시험을 굳게).** 인코딩 우회 시험이 상태 코드 300 이상만 봐서 중계가 깨진 500도 지나갔다. 500 미만을 더했다. 위젯 관리 화면용 리스너의 판정에 관리 화면용 리스너가 가진 "버퍼링을 끄거나 요청 수를 세거나 허용 목록을 두지 않는다" 잠금이 없어, 금지 지시문 목록을 상수(`LISTENER_FORBIDDEN_DIRECTIVES`)로 뽑아 둘이 함께 쓰게 하고 변이 시험 셋을 더했다.
- **남겼다, 이유는 한 줄.** `cases.json`의 `widget_admin_upstream`과 `widget_admin_upstream_signals`가 호스트만 다른 사본이라는 지적은 폴더 `README.md`가 이유(진단 글이 호스트마다 다르다)를 적었다. `widget-admin-ui/next.config.test.ts`가 사례 표의 상류 칸을 읽지 않는 것은 관리 화면 앱과 다르지만, 이 앱의 상류 판정은 `tools/loopback.test.ts`가 읽는 표가 잠그고 설정 파일 쪽 판정은 `next.config.test.ts`가 따로 잠근다(폴더 `README.md`의 읽는 시험 목록도 그렇게 적었다). 인코딩 우회 시험의 `/internal/…` 변형 여섯은 위젯 관리 서버에 `/internal/`이 아직 없어 변이를 잡지 못한다(`/internal/`을 더하는 티켓이 다시 본다). 헌법 판의 비워 둔 3.1.22·3.1.23 문장은 그 번호를 쥔 형제 브랜치(04, 13)가 병합될 때 늦게 병합하는 쪽이 적는 규약이라 이 브랜치에서 적지 않았다. 위젯 이미지가 하는 `playwright` 정리는 이 앱에 playwright 의존이 없어 가져오지 않았다.

이 반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장): "시간 제한을 30분으로 올렸다. 이 PC의 한 바퀴 14.3분", "방화벽이 처음부터 막는 서버에서는 운영자가 쓰는 주소에 대해서만 8444를 열어야 닿는다", "메모리 제한은 두지 않는다. 오래 띄운 이 서비스의 메모리를 재지 않아 값을 고를 근거가 모자라다", "인코딩 우회 응답은 300 이상 500 미만이다".

## PR 직전 리뷰(CodeRabbit CLI)

인계받은 세션이 PR 앞에 `coderabbit-review` 서브에이전트를 돌렸다. `coderabbit auth status`의 `Seat:` 줄은 `not assigned`(Plan Free, CLI 0.7.5)였고 리뷰는 끝까지 돌았다(지적 4건, 변경 파일 38개라 한도에 걸리지 않았다). 지적마다 파일을 열어 확인했다.

- **고쳤다 (Minor 셋, 모두 문서).** 루트 `README.md`의 `deploy/` 설명이 위젯 관리 화면 이미지에도 컨텍스트는 저장소 루트이고 인자는 `APP_VERSION`이라는 문장을 붙여 Dockerfile 머리 주석(컨텍스트 `web/`, 인자 `IMAGE_VERSION`·`IMAGE_REVISION`·`IMAGE_SOURCE`)과 어긋났다. 이미지별로 갈라 적었다. `deploy/standalone/README.md`의 터널 절차는 "위젯 테스트 페이지" 링크가 내 PC의 443으로 가는데 443 터널이 없는 점을 적고 두 길(443 터널 더하기, `WIDGET_ADMIN_UI_PORTAL_URL` 채우기)을 더했다. 업그레이드 노트의 터널 명령은 8443 터널도 함께 열라고 더했다(로그인이 8443에서 이뤄지기 때문이다).
- **오탐 하나.** `e2e/stack.ts`의 `repositoryName("widget-admin-ui")`가 해석되지 않는다는 Major 지적은 `tools/release_ci.py`의 `IMAGES`와 `docker-bake.hcl`에 그 이름이 있어 오탐이다.
- 보안·버그·성능 축의 유효 지적은 없었다.

## 커밋

- 브랜치 끝 커밋 `feat!: 단독 compose와 프록시에 위젯 관리 화면을 더한다 (portal-admin 14)`(파일 38개). pre-commit이 모두 통과했다(`checks` 묶음 799.0초: web-verify 449.6초, pytest 796.5초, 헌법 판 검사와 변이 표 검사 포함). 이 커밋의 pre-commit이 손으로 치는 다섯(pytest, pyright, lint-imports, web verify, ruff 둘)을 갈음한다. ruff는 위 "확인한 것"에서 손으로 쳤다.
- 인용 대조 경고 8건(막지 않는다). 모두 이 일지가 셀프 리뷰에서 고치기 전의 옛 문구나 판정 문구를 따옴표로 옮긴 것이다. 새 세션이 일지를 고칠 때 따옴표를 떼도 된다.
- PR 제목은 `feat!:`이다. 운영자가 올릴 때 손댈 것이 생겼다(방화벽에서 8444, 환경 변수 `AGENT_OS_WIDGET_ADMIN_ADDRESS`·`AGENT_OS_WIDGET_ADMIN_PORT`, 위젯 관리 화면의 시작 값 `WIDGET_ADMIN_UI_ADMIN_URL`·`WIDGET_ADMIN_UI_PORTAL_URL`). 원고는 `docs/release-notes/upgrade/widget-admin-ui-port.md`다.

## 인계 (커밋 뒤)

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `커밋 뒤` 경계에 와서 같은 브랜치·워크트리의 새 세션에 넘긴다. 이 세션이 받은 범위("PR과 병합까지")는 이 경계에서 끝나지 않는다. 열린 PR은 없고 푸시도 아직이다. `origin/dev`가 한 커밋 앞서 있다(티켓 02의 일지와 티켓 파일만 바뀌어 이 브랜치와 겹치는 파일이 없다. `git diff --name-only HEAD...origin/dev`로 봤다). 푸시 훅이 뒤처졌다며 막으면 `git merge origin/dev`로 합치고 `uv run python tools/plan_table.py`를 친다. 새 세션은 푸시, PR 열기, 봇 회차(`merge.md` 2), 병합(`merge.md`의 "워크트리에서 병합할 때")을 한다. 병합 뒤 일지의 "다음"을 채운다.

사용자에게 알릴 것(마지막 보고에 옮긴다): 첫 `run_checks.py`의 pytest가 4200초 제한에 닿아 어떤 시험이 `F`·`E`였는지 알 수 없고 같은 전체를 다시 치니 9941건이 통과한 것, 셀프 리뷰 뒤 e2e 재실행의 첫 번째에서 `portal`이 재시작을 되풀이한 원인을 확인하지 못한 것(다시 치니 통과), `e2e-standalone`의 시간 제한을 20분에서 30분으로 올린 것(이 잡은 main으로 가는 PR에서만 시험까지 돈다).

open-session을 부른다 2026-12-15T15:11:20Z

## 다음

(병합 뒤 채운다.)
