# 2026-12-25 06:12 로그인 서버 목록 화면의 셀프 리뷰와 병합 (portal-login-admin 티켓 06)

앞 세션은 `docs/journal/2026-12-25-0559-login-server-list-screen.md`다. 이 세션의 사용자 메시지는 지시문 하나이고, 원문은 그 일지의 "## 지시문" 절에 있다.

## 셀프 리뷰

고정점 `f68d1308`(`origin/dev`), 커밋 0개, 추적 파일 158개(그 가운데 정답 사진 146개)와 미추적 파일(새 파일과 새 정답 사진). 표준 축(sonnet)과 명세 축(본 세션 모델) 두 서브에이전트가 봤다. Critical·Major는 없었다. 두 축 모두 시험·변이·e2e는 돌리지 않았다(슬롯 규칙).

고친 것:

- 스토리 자료의 항목 순서가 이름 차례가 아니었다(두 축). `LoginServersScreen.stories.tsx`를 corp, lab, partner로 바꾸고 알림 단언도 같이 바꿨다. 서버가 이름 차례로 답하므로(`login_server_store.py`의 `ORDER BY l.name`, 코드를 읽었다) 앞의 자료는 서버가 줄 수 없는 모양이었다. `LoginServersPage.test.tsx`의 "상태 셋" 자료도 같은 순서로 바꿨다.
- `testing/setup.ts` 주석이 "시험은 `history.replaceState` 로 주소를 고른다"고 했는데 그런 시험이 없었다(두 축). `OperatorScreen.test.tsx`에 `/login-servers`에서 "로그인 서버"가 지금 화면인지 보는 사례를 더했다. 이 사례가 `OperatorScreen`이 `usePathname()` 값을 탐색에 넘기는 연결을 본다.
- 앞 일지의 "기존 화면 사진은 모두 바뀌었다"가 틀렸다(두 축). 174장 가운데 146장이 바뀌었고 28장은 그대로다(`git ls-files`와 `git diff --name-only HEAD`로 셌다).
- `lib/paths.ts` 머리 주석이 이 앱의 주소를 모두 담은 것처럼 읽혔다(표준 축). 담은 주소의 범위로 좁혔다.
- 카드의 `<dl>` 틀이 두 목록에 따로 있었다(표준 축, 판단 사항). `CardField.tsx`의 `CardFields`로 뽑아 둘이 함께 쓴다.

남긴 것:

- `NewSitePage`가 사이트 이름을 부호화하지 않고 `router.push`에 넣는다. 이 티켓 전부터 있던 코드이고, 사이트 이름은 `widget_admin.settings.SITE_NAME_PATTERN`(`^[a-z][a-z0-9-]{1,62}$`)이라 부호화할 글자가 없다(코드를 읽었다).
- `"/sites"`, `"/new"` 글자가 여러 파일에 남아 있다. 이 티켓 전부터 있던 코드다.
- `hooks/queries/loginServers`의 SWR 옵션과 `LoginServerList`의 머리·받는 중·실패 짜임이 사이트 목록과 겹친다(판단 사항). 티켓이 그 셋을 "사이트 목록과 같다"고 적었다.
- 변이 표의 1·2번, 6·7번이 같은 표지를 쓴다(Nit). 변이는 하나씩 돌고, 표지는 그 변이가 빨갛게 하는 단언의 문구다.
- "상태 셋" 시험이 색 클래스를 단언한다(Nit). jsdom 은 CSS 를 풀지 않는다.

## 화면 작업 전 확인

`/sync-design-system 확인`: 웹 편집이 없었다(`act: continue`, `decide`의 출력).

## 다시 돌린 검사

리뷰를 반영한 뒤 "커밋 실패 중재 처리" 세션에서 선택 시험 차례를 받아 돌렸다(06:39~06:53, 모두 명령의 출력에서 봤다).

- `pnpm -C web verify`: 첫 번은 새 시험 사례의 Prettier 서식으로 빨강이었다. `prettier --write`로 고친 뒤 통과했다(시험 파일 275개, 5041개 통과, 1개 건너뜀).
- `pnpm -C web visual:widget-admin:update`와 `visual:widget-admin`: 각각 102개 통과. 새 로그인 서버 사진에서 항목이 corp, lab, partner 순인 것을 `filled-1280-light`와 `several-must-reenter-320-light`를 열어 봤다.
- 위젯 관리 화면 e2e(`pnpm -C web/apps/widget-admin-ui exec playwright test`): 12개 통과.
- `tools/mutate.py --check`(변이 일곱의 원문 확인): 통과. 변이를 다시 돌리지는 않았다. 앞 세션이 돌린 것이고, 이번에 바꾼 곳은 변이가 겨누는 줄 밖이다.
- `uv run python tools/sibling_overlap.py`: 번호 겹침 없음. 03 워크트리가 `.scratch/portal-login-admin/probes/README.md`를 함께 고친다(글자 충돌 후보).
- pytest, ruff, pyright, lint-imports: 파이썬을 바꾸지 않았고, 커밋의 pre-commit 결과로 갈음한다.
- 첫 커밋 시도(07:13~07:24)는 pre-commit 의 `mutation tables` 검사에서 막혔다(커밋 출력에서 봤다). `SiteList.tsx`의 조각을 `LastChanged.tsx`와 `lib/paths.ts`로 옮기면서 `.scratch/portal-admin/probes/site_list_mutations.toml`의 원문 둘이 0번이 되었다. 앞 세션도 이 세션도 옮긴 코드를 겨누는 옛 변이 표를 커밋 전에 보지 않았다. 나머지 검사(pytest, web-verify, pyright, 타입 우회, 지침, 훅 러너 등 11개)는 통과했다. 두 원문을 새 자리로 옮기고 그 둘(6·7번)만 돌려 기대대로 빨강인 것을 도구의 출력으로 봤다. `tools/mutate.py --staged`는 문제 0이다.
- 두 번째 시도(07:25~07:35)는 pytest 하나만 실패했다(10604개 통과, 1개 실패, 커밋 출력에서 봤다). `tests/tools/test_proc_command_line.py`의 `test_살아_있는_프로세스의_명령_줄을_낱말로_읽는다`가 띄운 자식의 명령 줄을 `python.exe` 경로 하나로 읽었다. 이 브랜치는 파이썬을 바꾸지 않았고, 그 파일만 단독으로 돌리면 12개가 통과했다. 부하가 있을 때 인자가 채워지기 전의 값을 읽은 것으로 어림한다(재지 않았다). 회고 대기열 0456(닫힘)은 값이 `None`인 증상이었다.
