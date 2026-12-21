# 2026-12-22 (05:19) 등록부터 위젯 테스트 페이지까지 브라우저로 한 번 끝까지 간다 (portal-admin 티켓 17)

브랜치 `feature/17-end-to-end-browser-test`, 워크트리 `.claude/worktrees/17-end-to-end-browser-test`. 모델 Sonnet 5.5 / high. 다른 세션이 연 곁 세션이다. 컨텍스트 압축을 한 번 거쳤다. portal-admin의 마지막 티켓이다.

## 사용자 프롬프트

처음 지시문은 티켓 16을 병합한 세션이 낸 것이다(일지 2026-12-21-2047-closed-site-notice의 "다음"). 사용자의 새 프롬프트는 이 세션에 없다.

> 시작 프롬프트: /implement .scratch/portal-admin/issues/17-end-to-end-browser-test.md

범위는 PR과 병합까지이고, 병합은 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 따른다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일

- **준비(`web/apps/widget-admin-ui/e2e/stack.ts`).** 03이 세운 준비(`serve`, 위젯 관리 서버, 위젯 관리 화면 앱)에 관리 화면 앱과 위젯 테스트 페이지를 더했다. 여섯 프로세스(`serve`, 위젯 관리 서버, 관리 화면 앱, 위젯 앱, 위젯 테스트 페이지, 위젯 관리 화면 앱)와 중계가 모두 `127.0.0.1`의 다른 포트에 선다. 로그인 쿠키는 호스트에 묶이고 포트는 따지지 않으므로 관리 화면에서 한 로그인이 셋에 같이 실린다. 위젯 테스트 페이지와 위젯 관리 서버는 서로를 요청 때만 부르므로 위젯 테스트 페이지의 포트를 먼저 고른다. 위젯 관리 화면 앱에는 시작 값 셋(`WIDGET_ADMIN_UI_SERVER_URL`, `WIDGET_ADMIN_UI_ADMIN_URL`, `WIDGET_ADMIN_UI_PORTAL_URL`)을 넘긴다. 시험의 사이트 파일에는 발급자 `ISSUER` 하나만 있다.
- **공유 패키지(`web/packages/e2e-stack/src/widget-admin.ts`).** `startWidgetAdmin`에 마지막 선택 인자 `portalUrl`을 더해 `WIDGET_ADMIN_PORTAL_URL`로 넘긴다(없으면 옛 동작). 위젯 쪽 데이터베이스의 `site_changes`를 읽는 `readSiteChanges`와 그 줄을 읽는 `parseChange`(타입 가드, `as` 없음)를 더했다.
- **시험(`web/apps/widget-admin-ui/e2e/walkthrough.e2e.ts`).** `test.step` 여덟으로 1~8단계를 한 시험에 담았다. 단계가 앞 단계의 상태(로그인, 등록한 사이트)에 기대므로 시험은 하나다. 파일 이름이 가장 뒤라 앞의 시험이 본 사이트 목록에 이 시험의 사이트가 끼지 않는다. 4단계는 실제 Tab을 최대 150번 눌러 포커스가 미리보기 안에 한 번도 서지 않고 저장 단추에는 닿는 것을 본다. 7단계는 `create`, `update` 두 줄과 계정 이름과 이전·새 값을 본다. 8단계는 사이트 파일에 없는 발급자의 사이트를 등록해 목록의 "열리지 않음" 줄, 표 위의 알림(까닭 문장까지), 위젯 테스트 페이지의 사이트 고르기에 없음, 첫 사이트는 그대로 열림을 본다.
- **변이 표(`.scratch/portal-admin/probes/walkthrough_mutations.toml`).** 이 시험만 지키는 이음매 셋에 변이를 건다. 미리보기의 `inert` 빼기, `isClosed`가 `closed`를 읽는 자리, `startWidgetAdmin`이 위젯 테스트 페이지 주소를 넘기는 자리. 표지는 변이를 넣어 실제 실패 출력을 본 뒤 골랐다.
- **기능 단락과 끝 줄.** 마지막 티켓이라 `docs/release-notes/features/portal-admin.md`(327자 한 단락)와 기능 계획의 `**끝:** 2026-12-22`를 싣고 `plan_table.py`를 돌려 `.scratch/plan.md`를 고쳤다. 프로브 색인에 새 변이 표의 줄을 더했다.

운영 코드(서버, 화면)는 고치지 않았다. 09~16이 만든 것을 처음 한 길로 잇는 시험이라, 처음부터 빨강을 본 적은 없다(시험 쪽 실수로 두 번 빨갰다가 초록이 됐다). 그래서 이 시험이 지키는 이음매에 변이를 넣어 빨강을 봤다.

## 중간에 고친 것

- 6단계 첫 실행: 고지의 짧은 줄은 덮개 안이 아니라 위젯 아래쪽의 `group "고지"`에 선다. 단언 자리를 옮겼다.
- 8단계 둘째 실행: 닫힌 사이트의 알림은 역할이 `alert`가 아니라 `status`이고 제목은 "위젯 테스트 페이지가 열지 않는 사이트가 있다"다. 단언을 그렇게 고쳤다.
- 관리 화면 앱의 시작 래퍼에는 `build` 명령이 없어, Next 실행 파일을 직접 불러 지었다(`AGENT_OS_UPSTREAM`을 준다).
- 변이 둘째 표의 첫 판은 `"never"`로 바꿔 Next의 빌드가 타입 오류로 먼저 터졌다. `"unknown"`으로 고쳐 시험의 단언이 빨개지게 했다.
- Prettier가 `widget-admin.ts`, `stack.ts`, `walkthrough.e2e.ts` 셋의 서식을 지적해 `--write`로 고쳤다.

## 셀프 리뷰

범위: base `48ce5843`, 수정 7개, 미추적 4개, 커밋 0개. 표준 축은 `sonnet`/high, 명세 축은 이 세션의 모델로 돌렸다. 두 축 모두 Critical은 없었고 확정 위반은 표준 축 0개였다. 명세 축은 4단계와 7단계의 단언이 약하다는 것을 Major로 낼 만한 지적으로 냈다.

고친 것:
- **4단계 Tab 루프.** `blur()`만으로는 Tab의 출발점이 마지막 입력칸에 남아 문서 처음부터 그 칸까지를 밟지 못한다는 지적(명세 축은 손으로 재지 않았다고 적었다). 문서 맨 앞에 임시 요소를 두어 포커스를 주고 지워 출발점을 문서 처음으로 옮긴다. 150번 안에 몸통으로 돌아오지 않아도 통과하던 틈은 `wrapped` 단언으로 닫았고, 늘 참이던 `pressed > 0` 조건은 뺐다. 실패 문구는 `포커스가 미리보기 안에 섰다(Tab N번째)`로 바꿔 변이 표의 표지를 번호와 무관하게 했다.
- **7단계.** 이전 값을 값으로 본다. 고침은 `heading`과 `notice_summary`가 `{ before: null, after: … }`, 등록은 `agent: { after: "echo" }`이고 `heading`은 없다.
- **`readSiteChanges` 독스트링.** "등록과 지움은 값 하나씩"이 틀렸다. 등록은 값이 있는 칸마다 `{ after }`, 지움은 `{ before }`, 고침은 `{ before, after }` 쌍이다(`site_store._present`와 `_changed`를 읽었다). `parseChange`는 배열인 `changes`도 통과시키던 것을 거절한다.
- **문서 셋.** 새 준비가 Next 앱 셋을 더 짓는데 옛 서술이 그대로였다. `ci.yml`의 `e2e-widget-admin` 주석, `playwright.config.ts` 머리 주석, `CLAUDE.md`의 위젯 관리 화면 e2e를 치는 때(관리 화면, 위젯, 위젯 테스트 페이지의 로그인과 사이트 받기와 열림 판정을 건드렸을 때도). `CLAUDE.md`는 `writing-for-agents`를 읽고 한 구절만 더했다.
- **"이 시험만 지키는" 과장.** 둘째 변이(`lib/openness.ts`의 닫힘 읽기)는 티켓 16의 변이 표도 겨누고, 셋째는 제품 코드가 아니라 e2e 준비의 배선이다. 변이 표 머리 주석과 프로브 색인을 사실대로 고치고, 6단계의 질문과 7단계는 변이로 지키지 않는다는 "겨누지 않는 것"을 더했다.
- **릴리스 노트.** "보고서 주소"는 화면의 칸 이름이 아니라 "보고서 링크"다.
- **작은 것.** 중복 구조 분해를 하나로 합치고, 저장 띠를 찾는 `getByRole("group", { name: "저장" })`가 세 곳이라 `saveBar` 도우미로 뽑았다. 일지의 프로세스 수를 일곱에서 여섯으로 고쳤다.

남긴 것과 이유:
- **준비 코드가 `apps/portal/e2e/stack.ts`(`startPortal`, `buildWidget`, `PortalLaunch`)와 `apps/admin/e2e/stack.ts`(`buildAdmin`)의 복사라는 지적(표준 축, Duplicated Code와 Shotgun Surgery. 명세 축도 명세가 준비를 `e2e-stack`에 더하라고 한다고 짚었다).** 합치려면 포털 앱과 관리 화면 앱의 e2e 준비도 같이 고쳐야 해 이 티켓의 범위(위젯 관리 화면 앱의 e2e)를 넘고, 각 앱의 CI 잡(`e2e-portal`, `e2e`)이 따로 돈다. 포털 설정 판 `"4"`가 바뀌면 이 시험의 포털이 시작에 실패해 소리 나게 빨개지므로 조용한 어긋남은 아니다. 회고 후보로 넘긴다.
- **티켓 16 일지가 남긴 "17에서 중복이 드러나면 줄인다"의 판단.** 16의 단독 배포 e2e 둘째 시험은 compose가 잇는 주소(`http://portal:3000`)가 실제로 이어지는지를 API로 보고, 17의 8단계는 로컬 포트의 두 서버로 화면을 본다. 겹치는 것은 "두 서버가 닫힘의 까닭을 같게 읽는다"뿐이고, compose 주소는 16만, 화면은 17만 본다. 줄이지 않는다.
- **`parseChange`의 단위 시험이 없다는 것.** `readSiteChanges`는 Docker 데이터베이스에 붙어 돌아 이 e2e가 지나가며 보고, 위의 배열 거절은 한 줄이라 시험을 따로 더하지 않았다(어림).
- **`widget-admin-server.md`의 "값을 넣는 화면은 아직 없다"와 이 기능 단락이 한 릴리스 노트에 함께 실리면 어긋난다는 지적.** 기능 단락은 기능마다 한 파일이고 합치는 방식은 `tools/release.py`와 `operations.md`의 "릴리스 노트 원고"가 정한다. 둘 다 이 기능의 시점이 다른 단락이라 앞 단락(위젯 관리 서버가 선 시점의 서술)은 건드리지 않는다.
- **파일 이름 순서에 기댄 것, `env.ts`의 값 넷(Data Clumps).** 순서는 머리 주석이 밝히고 `workers: 1`을 `playwright.config.ts`에서 확인했다(표준 축). 값 넷은 앞 티켓의 값과 같은 모양이라 둔다.

## 검증

- 정적 검사(도구의 출력): `pnpm -C web verify` 초록(270개 파일, 4991개 통과, 1개 건너뜀. 리뷰 반영 전 판), `ruff check`·`format --check` 초록, `pyright`와 `lint-imports`는 러너에서 통과했다. 리뷰 반영 뒤에 고친 web 파일은 prettier `--write`를 다시 돌렸고, tsc와 eslint는 커밋의 pre-commit이 돈다.
- 러너 `tools/run_checks.py`(반영 전 판, 도구의 출력): 한 번에 pytest 1개(`test_시작과_이어_가기와_결정은_앱이_받은_타임아웃으로_끊긴다`)와 web 1개(`apps/portal/server/site-gate.test.ts`의 "열리는 사이트는 위젯의 이름과 audience 와 함께 낸다", `위젯 테스트 페이지 설정을 받아 오지 못했다(제한 시간)`)가 빨갰다. 둘 다 제한 시간에 걸린 시험이고, 러너와 `sibling_overlap`, ruff 등을 함께 돌리던 때다. 두 시험을 단독으로 돌리니 통과했다(pytest 1개 1.8초, vitest 9개 1.0초). 내 변경(e2e 준비, 시험, 문서)이 닿는 파일이 아니라 부하로 인한 흔들림으로 보지만 원인은 재 보지 않았다(어림). 커밋의 pre-commit이 전체를 다시 돈다.
- 위젯 관리 화면 e2e `pnpm -C web/apps/widget-admin-ui exec playwright test`(이 PC, 도구의 출력): 리뷰 반영 뒤 12개 통과(1.3분). 새 시험은 3.6초.
- 위젯 테스트 페이지 e2e `pnpm -C web/apps/portal exec playwright test`: 54개 통과(1.2분). `e2e-stack`의 `startWidgetAdmin`에 선택 인자를 더했으므로 그 소비자를 친 것이다.
- 변이 표 `tools/mutate.py .scratch/portal-admin/probes/walkthrough_mutations.toml`: 기준선 초록, "변이 3 모두 기대대로"(표지 포함, 도구의 출력). 반영으로 표지를 바꾼 뒤 다시 돌린 판이다. 끝난 뒤 변이 대상 파일에 변이가 남지 않은 것은 `git status`로 봤다(`PreviewPanel.tsx`와 `openness.ts`는 변경 목록에 없고 `widget-admin.ts`의 해당 줄은 `portalUrl` 그대로).
- 카나리아: `.claude/rules/widget-admin.md`는 고치지 않았고 `CLAUDE.md`를 고쳤지만 `tools/sibling_overlap.py`가 카나리아 알림을 내지 않았다(종료 코드 0, 도구의 출력). 재측정 항목 `canary-relogin-remeasure`는 그대로 사람 몫이다.
- 실제 모델 e2e(`llm_widget`, `llm_portal`)와 로컬 모델 시험, 단독 배포 e2e, 사진 비교는 돌리지 않았다. 이 변경이 위젯, 위젯 테스트 페이지의 서버, 서버의 최종 사용자 경로, `deploy/`, `packages/ui`, `apps/widget-admin-ui`의 화면을 고치지 않고 e2e 준비와 시험과 문서만 더하기 때문이다(범위는 CLAUDE.md 검증 명령 줄에서 읽었다).

(봇 회차, 회고, 다음은 각 단계가 끝난 턴에 채운다.)
