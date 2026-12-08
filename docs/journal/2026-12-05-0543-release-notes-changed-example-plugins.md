# 릴리스 노트의 바뀐 예시 플러그인 절 (ops-backup-upgrade 12)

브랜치 `feature/12-release-notes-changed-example-plugins`, 워크트리 `.claude/worktrees/12-release-notes-changed-example-plugins`. 이 세션의 제목은 `feature/12-release-notes-changed-example-plugins`였다.

## 사용자 프롬프트

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: `.scratch/ops-backup-upgrade/issues/12-release-notes-changed-example-plugins.md`
> 다음 작업: 12번 티켓. 릴리스 노트의 바뀐 예시 플러그인 목록 / 다음 단계: 구현 / 어디서: 새 세션. 나란히 여는 3 중 2. EnterWorktree로 새 워크트리에 먼저 들어간다 / 브랜치 `feature/12-release-notes-changed-example-plugins` / 모델 Sonnet 5.5 / high / 읽을 것: 일지 `docs/journal/2026-12-05-0103-ops-backup-upgrade-tickets.md`의 "다음" / 이번 요청 범위: 티켓까지

## 한 것

1. 워크트리에 들어가 브랜치 이름을 `feature/12-…`로 맞췄고 티켓을 `in-progress`로 바꿨다. `uv sync`와 `pnpm install`은 끝났다.
2. 시험을 먼저 썼다(`tests/tools/test_release.py`의 `test_바뀐_예시_플러그인_절…` 일곱과 `test_플러그인_폴더_안의_…` 하나). 긍정 둘이 빨강, 부정은 구현 전부터 초록이었다.
3. `tools/release.py`에 `changed_plugins`와 상수 셋(`PLUGINS`, `PLUGIN_KINDS`, `RULES_FILE`), `_exists_at`을 더하고 `render_notes`가 "올릴 때 할 일" 다음, "새 기능" 앞에 절을 둔다.
   - 지난 판 태그와 `head`의 순 변경(`git diff --no-renames --name-only`)에서 `plugins/<종류>/<이름>/` 아래 파일이 든 플러그인을 하나로 센다. 가름은 두 판에서 그 폴더에 파일이 있는지(`git ls-tree`)로 낸다.
   - `plugins/rules.toml`은 줄 끝에 `- rules.toml: 바뀜`. `plugins/README.md`와 종류 폴더 바로 아래의 `.gitkeep`은 플러그인 이름이 없어 들지 않는다(플러그인 폴더 안의 같은 이름 파일은 센다. 셀프 리뷰가 임시 저장소로 재현해 독스트링과 operations.md를 고쳤다). 지난 판이 없으면 빈 목록이다.
4. `docs/constitution/operations.md`의 릴리스 노트 절에 "바뀐 예시 플러그인 절" 문단을 더했다(원고 셋 목록 뒤, "느낌표의 기준" 앞).
5. 부정 시험의 빨강을 보려고 변이 표 `.scratch/ops-backup-upgrade/probes/release_notes_plugins_mutations.toml`을 썼다(변이 여덟, 모두 기대대로 빨강. `-vvv`로 diff 줄을 다 찍게 한 변이가 셋이다). 프로브 README 표에는 줄을 두지 않았다(`deploy_guide_mutations.toml`도 그 표에 없다).
6. `uv run ruff check .`, `uv run ruff format --check .`가 통과했고 `uv run python tools/run_checks.py`가 모두 Passed였다(pytest 861초, web-verify 867초).

## 번복·고친 것

- 변이 표의 표지를 시험 원문에 글자 그대로 있는 문구(`- rules.toml: 바뀜`)로 골랐다가 도구가 막아, 변이를 "줄을 다르게 적는다"로 바꿔 `- 규칙 파일: 변경`을 표지로 썼다. 아직 커밋하지 않았다.

## 아직 안 한 것

- 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`)는 백그라운드로 띄웠지만 끝나지 않은 채 인계하며 멈췄다. 결과가 없다. 새 세션이 다시 친다(Docker와 비어 있는 80·443·3000·8443 포트가 든다).
- `/code-review`(셀프 리뷰)를 아직 하지 않았다. 새 세션이 `git merge-base origin/dev HEAD`로 base를 잡아 한다.
- 티켓 파일의 체크박스와 `Status: done`, `uv run python tools/plan_table.py`로 `.scratch/plan.md` 싣기, 커밋이 남았다. 이 티켓은 기능의 마지막 열린 티켓이 아니므로(01·13 등이 남는다) `**끝:**` 줄과 기능 단락은 없다. 운영자가 올릴 때 손댈 것이 없어 느낌표와 `upgrade/` 원고도 없다.
- 밀 주장(PR 직전 리뷰에 넘길 새 사실 문장): operations.md의 "순 변경만 본다"는 서술이 아니라 코드 독스트링의 "범위 안에서 더했다 지운 플러그인은 들지 않는다"이다(시험 `…더했다_지운_플러그인을_세지_않는다`가 고정한다).

## 인계

- 경계 `셀프 리뷰 직전`. 제목을 `feature/12-release-notes-changed-example-plugins (인계함)`으로 바꿨고(바꾸기 전 제목은 `feature/12-release-notes-changed-example-plugins`), 띄운 백그라운드 e2e를 멈췄으며(남은 e2e 컨테이너는 `docker ps`에 없었다), 워크트리 잠금을 풀었다.
- open-session을 부른다 2026-12-04T20:46Z

## 시험 도우미를 고친 것

- 처음 쓴 시험 도우미(`_plugin_files(**files)`의 `__`를 `/`로 바꾸는 꼴)는 `agent.py` 같은 점이 든 이름을 만들 수 없어 `*paths`를 받는 꼴로 바꿨다(pyright 진단이 낸 것을 읽고 고쳤다).

## 근거의 종류

- 위 "한 것" 6의 통과는 `tools/run_checks.py` 출력의 `Passed` 줄을 읽은 것이다(`C:/Users/User/AppData/Local/Temp/claude/…/scratchpad/checks.log`의 끝 25줄).
- 변이 여덟의 빨강은 `tools/mutate.py`가 출력한 `기대 빨강, 결과 빨강` 줄을 읽은 것이다(한 번에 다 돈 것이 아니라 1·2·6·8, 5·7, 3·4로 나눠 세 번 돌렸다. 표지를 고치기 전 판의 어긋남은 표지 문구 때문이었다).

## 셀프 리뷰 (새 세션, 기준 134aa26df)

범위: 변경 파일 넷, 커밋 0, 미추적 둘. 표준 축과 명세 축 서브에이전트가 돌았다. Critical·Major는 없었다.

고친 것(모두 Minor·Nit, 서브에이전트가 임시 저장소에서 `changed_plugins`를 불러 재현한 것):

- `changed_plugins` 독스트링이 `plugins/README.md`와 `.gitkeep`이 종류 폴더 바로 아래라 이름이 없어 들지 않는다고 적었다. README는 `plugins/` 바로 아래이고, 플러그인 폴더 안의 `README.md`·`.gitkeep`은 센다(`plugins/agents/z/.gitkeep`만 더하면 `- agents/z: 새로 생김`). 독스트링과 operations.md의 새 문단을 그에 맞게 고쳤고, 폴더 이름 바꾸기가 두 줄(없어짐과 새로 생김)이 되는 것과 파일 권한만 바뀐 플러그인도 바뀜으로 잡히는 것을 적었다(권한 쪽은 이 병합 뒤 리뷰에서 서브에이전트가 `git update-index --chmod=+x`만 한 임시 저장소로 `- agents/m: 바뀜`이 나오는 것을 확인했다).
- 변이 표 머리 주석의 "표지는 노트 글에만 있다"는 일곱째(pytest 목록 비교 설명)와 여덟째(git 오류 메시지)에 맞지 않아 고쳤다.
- 일지의 시험 수("여덟과 하나")는 실제로 일곱과 하나다. 고쳤다.

남긴 것과 이유:

- `.scratch/release-image/spec.md`와 티켓 04의 노트 차례 "일곱"은 그대로 둔다. 끝난 기능 release-image의 기록이고 지금의 차례 원천은 operations.md다.
- `changed_plugins` 안의 가름 문자열 삼항과 git 호출 수(플러그인마다 둘)는 Nit이고 예시 플러그인이 몇 개뿐이라 둔다.

근거의 종류: 위 재현은 서브에이전트가 임시 저장소로 `changed_plugins`를 불러 본 것이다. 고친 뒤 `uv run pytest -q tests/tools/test_release.py -k "예시_플러그인 or 플러그인_폴더"`가 8 passed, `tools/mutate.py --check`가 변이 8 모두 원문 한 번씩, `ruff check`·`ruff format --check`가 통과한 것은 이 세션이 출력을 읽은 것이다.

## 단독 배포 e2e

처음 친 한 바퀴는 28개 가운데 27개 통과, 하나 실패(`deployment.e2e.ts:96` 위젯 테스트 페이지가 프록시 뒤에서 CSP 위반 없이 그려진다, `401 https://localhost/portal/sites/preview/token`)였다. 출력을 읽은 것이다.
- 같은 시험(`pnpm -C web/packages/e2e-standalone exec playwright test -g "위젯 테스트 페이지가 프록시 뒤에서"`)을 한 번 더 쳐 같은 401로 실패하는 것을 봤다. 이어 이 워크트리의 `tools/release.py`만 기준 커밋(`git show HEAD:tools/release.py`)으로 잠시 되돌려 다시 쳐도 같은 자리에서 같은 대로 실패했다(출력을 읽은 것이다). 복원한 판은 `git diff --stat`로 52줄 추가를 확인했다. 그래서 이 실패는 `dev`(134aa26df)의 기존 실패다. 원인은 찾지 않았다. 최근 `web/apps/portal`을 고친 것은 widget-login-state 계열(04, 02)과 admin-login 13이다(`git log -- web/apps/portal`을 읽은 것이고 원인이라는 증거는 아니다).

## 헌법 판

`docs/constitution/operations.md`에 문단 하나(바뀐 예시 플러그인 절)를 더해 `tools/sibling_overlap.py`가 판을 올리라고 했다. 문구 수정이라 patch로 3.1.13을 3.1.14로 올렸다(`docs/constitution/README.md`의 판 줄. 형제가 쓴 가장 높은 판은 3.1.13이었다, 도구 출력을 읽은 것이다).

2026-12-08에 `origin/dev`를 병합하니 dev가 이미 3.1.15까지 올려(3.1.14는 이 브랜치용으로 비워 두었다) 판 줄이 충돌했다. 선례(3.0.61 문장)대로 3.1.16으로 올리고 비워 둔 3.1.14 문장 끝에 "그 브랜치는 3.1.15 뒤에 병합되어 3.1.16으로 올렸다"를 붙였다(충돌 표지와 dev의 판 줄을 읽은 것이다).

## 첫 커밋 시도

pre-commit의 pytest가 23분 6초 걸려 4건 실패(`test_probe_kit` 배출 제한 시간, `test_rerun_gates` 게이트 몫 시간 넘김, `test_rerun_runner` 둘)로 커밋이 막혔다. 같은 네 건을 단독으로 쳤더니 4 passed였다(출력을 읽은 것이다). 시간 제한을 재는 시험이라 부하 속에서 흔들린 것으로 본다(어림. 이 변경은 그 시험이 부르는 코드를 건드리지 않는다). 다시 커밋한다.

## 병합과 둘째 셀프 리뷰 (2026-12-08, 기준 16bc9dce = origin/dev)

이어받은 세션이 `origin/dev`(8 커밋 뒤처짐)를 병합했다. 충돌은 `docs/constitution/README.md`의 판 줄 하나였다(`git merge` 출력을 읽은 것이다). dev가 3.1.14를 이 브랜치용으로 비워 두고 3.1.15까지 올려, 선례(3.0.61 문장)대로 3.1.16으로 올리고 비워 둔 문장 끝에 "그 브랜치는 3.1.15 뒤에 병합되어 3.1.16으로 올렸다"를 붙였다. `tools/sibling_overlap.py`는 번호 겹침 없음, 형제가 쓴 가장 높은 판 3.1.15를 냈다(출력을 읽은 것이다). 병합 뒤 `uv run pytest -q tests/tools/test_release.py tests/tools/test_check_notes.py`가 229 passed였다(출력을 읽은 것이다).

티켓 12의 완료 조건은 이미 모두 체크되어 있고 `Status: done`이다. 지시문은 `in-progress`로 맞추라고 했으나, `docs/agents/issue-tracker.md`가 PR을 열기 전에 done으로 바꾸라고 하고 CI가 done을 보므로 done을 유지했다(문서와 `tools/check_ticket.py` 독스트링을 읽은 것이다).

범위: 기준 16bc9dce, 파일 7개, 커밋 1개(병합 전), 미추적 0. 표준 축과 명세 축 서브에이전트가 돌았다. Critical·Major는 없었다. 두 에이전트가 임시 git 저장소로 `changed_plugins`와 `render_notes`를 직접 불러 서술을 대 봤다(새로 생김·바뀜·없어짐, 폴더 이름 바꾸기 두 줄, 권한만 바뀐 것은 바뀜, 더했다 지운 것은 없음, 첫 판 빈 목록, 종류 밖, 비ASCII와 공백 이름, `rules.toml`). 시험 수 "일곱과 하나"도 센 것과 맞았다.

고친 것(Minor):
- 일지 위 "셀프 리뷰" 둘째 항목이 권한만 바뀐 경우를 "못 보는 것"처럼 읽혔다. 실제로는 "바뀜"으로 잡힌다(`git update-index --chmod=+x`만 한 임시 저장소에서 `- agents/m: 바뀜`, 서브에이전트가 실행해 본 것). 일지 문장을 고쳤다.
- operations.md의 "운영자가 이 목록을 보고 필요한 것만 받는다"가 아직 없는 배포 안내(티켓 15)의 받는 명령을 현재형으로 단정해 "(받는 명령은 배포 안내가 적는다)"를 덧붙였다.

남긴 것과 이유(판단 사안·Nit, 표준 축 보고):
- `changed_plugins`를 비공개(`_changed_plugins`)로 하자는 제안은 두었다. 변이 표(`release_notes_plugins_mutations.toml`)가 소스 원문을 `old`로 쥐고 있어 이름을 바꾸면 표도 같이 고쳐야 하고, 첫 세션이 이미 같은 층의 공개·비공개 혼재를 보고 두었다.
- 한 함수 안 추상화 수준 혼재, `parts[0] == PLUGINS` 중복 조건, 가름 문자열 원시값, 부정 시험 다섯의 `not in`만 보는 단언: 변이 표 여덟이 빨강을 보장하고 동작은 바꾸지 않는 Nit이라 두었다.
- 일지 "한 것" 3·4의 "아직 커밋하지 않았다"는 기록이라 두었다.

다시 돌린 명령: 커밋이 부르는 pre-commit(`tools/run_checks.py`)의 결과로 갈음한다. 결과는 커밋 뒤 PR 본문에 적는다.

## PR 직전 리뷰 (CodeRabbit CLI, PR 696)

`coderabbit-review` 서브에이전트가 CLI 0.7.5로 이 브랜치의 변경 파일 7개를 모두 리뷰했다(`review_completed`, 종료 코드 0. `Seat: not assigned`, `Plan: Free`였고 리뷰는 정상으로 끝났다. 서브에이전트가 낸 보고를 읽은 것이다). Critical·Major는 없고 Minor 둘이 나왔다. 둘 다 유효한 지적이지만 고치지 않고 PR 본문 "남긴 위험"에 이유와 함께 적었다.

- `tools/release.py`의 `_exists_at`이 플러그인 폴더와 같은 이름의 일반 파일도 "있다"로 센다(`git ls-tree`가 파일 경로에도 한 줄을 낸다). 지난 판에 폴더였던 플러그인이 이번 판에서 파일이 되는 경우에만 "없어짐" 대신 "바뀜"이 된다. 플러그인 자리에 파일을 두는 일은 없어 남긴다.
- `changed_plugins`의 `git diff --name-only`는 따옴표·탭·줄바꿈이 든 경로를 따옴표로 감싸 내 그 플러그인이 노트에서 빠진다. 플러그인 이름은 `PLUGIN_NAME_PATTERN`(`^[a-z][a-z0-9-]{1,62}$`, `src/agent_os/sdk/ids.py:22`을 읽은 것이다)으로 제한되어 올바른 플러그인에서는 생기지 않아 남긴다.

pre-commit은 첫 두 시도에서 제한 시간을 재는 시험 하나씩(`test_probe_kit`의 배출, `test_rerun_runner`의 두 회차 시험)이 나란히 도는 다른 세션의 부하로 실패했고, 두 시험을 단독으로 쳤더니 모두 통과했다(`uv run pytest -q`로 손으로 쳐 읽은 것이다. 부하 탓은 어림이다). 셋째 시도가 전부 통과해 병합 커밋(922f5f92d)이 들어갔다.

## 다음

- 이 PR이 병합되면 티켓 15(배포 안내)의 막는 조건 둘 가운데 12가 풀린다. 나머지는 14다(티켓 12의 파일과 세션을 시작한 쪽의 지시문을 읽은 것이다).
- 이 기능(ops-backup-upgrade)의 티켓은 아직 열려 있어 `**끝:**` 줄과 기능 단락은 쓰지 않았다.
- 남긴 Minor 둘(위 PR 직전 리뷰)은 올바른 플러그인에서 나지 않는 극단 경우라 따로 티켓을 열지 않았다.
