# 티켓 09: 이름 바꾸기, 로그인이 풀리는 저장, 지우기 앞에서 묻는다

첫 세션의 제목은 `feature/09-confirm-rename-logout-and-delete`다. 셀프 리뷰 직전에 컨텍스트가 20만 토큰을 넘어 새 세션에 넘겼다.

## 사용자 프롬프트

첫 메시지 하나뿐이고 next-session 지시문을 붙여 넣은 것이다.

> 사용자: `.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 C:\project\agent이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login-admin/issues/09-confirm-rename-logout-and-delete.md`
> `다음 작업: .scratch/portal-login-admin/issues/09-confirm-rename-logout-and-delete.md. 로그인 서버의 이름 바꾸기, 로그인이 풀리는 저장, 지우기 앞에서 묻는다`
> `다음 단계: 구현`
> `어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다`
> `시작 프롬프트: /implement .scratch/portal-login-admin/issues/09-confirm-rename-logout-and-delete.md`
> `브랜치: feature/09-confirm-rename-logout-and-delete`
> `모델: Sonnet 5.6 / high`
> `읽을 것: docs/journal/2026-12-25-2137-close-sites-without-login-server.md의 "다음"`
> `이어받을 상태: 무거운 실행(pytest, vitest, 커밋, 변이, e2e, 사진 비교. 서브에이전트 것도 포함)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"(예상 시간 함께)을 보내 신호를 받고 돌린 뒤 "슬롯 반납"을 보낸다. 공용 agent-os-test-postgres 컨테이너는 내리지 않는다`
> `확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다`
> `이번 요청 범위: PR과 병합까지`

## 한 일 (커밋 전)

- tidy-checkouts로 루트 `dev`를 `adbd24f9`까지 당기고 병합된 워크트리와 브랜치 여덟을 지웠다. 워크트리 `.claude/worktrees/09-confirm-rename-logout-and-delete`에서 `origin/dev` 기준으로 브랜치를 땄다. `EnterWorktree`가 만든 빈 브랜치 `worktree-09-confirm-rename-logout-and-delete`가 남아 있다. `uv sync`와 `pnpm -C web install --frozen-lockfile`을 마쳤다.
- 디자인 시스템 웹 편집 확인은 `continue`였다.
- 티켓 상태를 `in-progress`로 바꿨다(첫 커밋에 싣는다). 수용 기준 체크와 `done`은 아직이다.
- 구현: 저장 앞의 확인 창(`lib/login-server-form/confirmation.ts`, `SaveConfirmDialog`), 지우기 창(`LoginServerDeleteDialog`), `deleteLoginServer`와 `useDeleteLoginServer`, "더 보기" 메뉴 부품 `molecules/MoreMenu.tsx`(사이트 화면 `SiteHeader`도 이 부품을 쓰게 했다), 로그인 서버 화면의 머리와 페이지 잇기, 스토리 다섯, 페이지 시험 둘(`LoginServerPage.confirm.test.tsx`, `LoginServerPage.delete.test.tsx`).

## 결정

- 창이 뜨는 조건은 앞뒤 공백을 뗀 값으로 견준다. 고친 칸 이름을 잇는 조사는 둘이면 "A와 B", 셋 이상이면 "A, B, C"다.
- 디자인(`mk-dialogs.dc.html`)의 "lab을 지울까"는 조사를 "를"로 고정했다. 이름이 어느 글자로 끝날지 몰라서다. PR 본문에 화면과 다른 점으로 적는다.
- 이름 바꾸기 창에서 새 주소가 둘이면 주소마다 눈에 보이는 라벨을 붙였다(복사 단추의 접근 이름은 "새로 등록할 <라벨>"). 하나면 라벨 없이 "새로 등록할 주소"다. 디자인에는 라벨이 없다. PR 본문에 적는다.
- 지우기 창은 "지울 수 없다"와 "지울까"를 다른 부품으로 두어, 422 `in_use` 답에 바뀔 때 새 창의 첫 링크에 초점이 선다.
- 화면이 없어진 뒤의 처리(이름 바꿈, 지움)는 `LoginServerPage`의 `moveOn` 하나가 맡는다.

## 고친 것

- 첫 빨강 실행에서 지우기 시험이 `serveDelete is not a function`으로 실패했다. 시험 도우미를 붙인 `cat >>` 호출이 돌지 않았던 것으로 어림한다(파일에 도우미가 없는 것은 Read로 봤다). `testing/loginServerPage.tsx`에 Edit로 다시 넣었다. 두 번째 빨강은 45 실패 / 21 통과였다(vitest 출력).
- 이름이나 로그인이 풀리는 칸을 고쳐 저장하는 기존 저장 시험은 창을 거치게(`saveAndConfirm`) 고쳤다. 기존 키보드 차례 시험에는 "더 보기"가 들어갔다(티켓의 수용 기준이 정한 차례).
- 지운 뒤의 시험이 `TypeError: Cannot read properties of undefined (reading '6')`를 냈다. 시험이 `SWRConfig`까지 함께 걷어 SWR이 캐시를 먼저 치운 탓이라, 지운 뒤에는 화면만 바꿔 끼운다(`openCorp`의 `leave`). 제품 코드는 고치지 않았다.

## 검증 (커밋 전, 2026-12-26)

아래는 모두 명령의 출력과 종료 코드로 본 것이고, 사진만 손으로 눈으로 봤다.

- widget-admin vitest: 세 프로젝트를 함께 돌려 557 통과 / 2 실패(둘 다 화면 시험)였고, 그 둘과 처리되지 않은 오류를 고친 뒤 화면 시험 프로젝트만 다시 돌려 종료 코드 0이었다. 스토리 시험 두 프로젝트는 앞 실행의 통과다(그 뒤 스토리는 고치지 않았다).
- `pnpm -C web typecheck`, `pnpm -C web exec eslint apps/widget-admin-ui --max-warnings 0`, `pnpm -C web exec prettier --check apps/widget-admin-ui` 통과.
- 위젯 관리 화면 e2e(`pnpm -C web/apps/widget-admin-ui exec playwright test`): "12 passed".
- `pnpm -C web visual:widget-admin`은 "18 failed / 130 passed"였다. 빨강은 로그인 서버 화면의 머리에 "더 보기"가 생긴 스토리 넷(first-open, more-open, portal-unavailable, dark)과 새 스토리 다섯이 폭 둘에서다. `:update`로 정답을 다시 만들었다. 새 창 사진 셋(이름 바꾸기 주소 둘 1280 light, 주소 하나 320 dark, 지울 수 없다 320 light)과 바뀐 머리 사진 하나(first-open 320 light)를 눈으로 봤다. 나머지 새 사진은 보지 않았다. 갱신 뒤 비교는 다시 돌리지 않았다(CI의 `visual` 잡이 본다).
- 남은 것: 셀프 리뷰, `pnpm -C web lint` 전체와 pre-commit(커밋이 돈다), 티켓 `done`과 `plan_table.py`.

## 다음으로 넘기는 것

- 슬롯 규약은 그대로다. 앞 요청의 마지막 메시지에 "셀프 리뷰 뒤 커밋 차례는 다시 요청하겠습니다"라고 보냈다. 커밋 전에 "슬롯 요청"을 새로 보낸다.

## 셀프 리뷰 (둘째 세션, base `adbd24f9`)

표준 축(sonnet·high)과 명세 축을 나란히 돌렸다. 두 축 모두 Critical·Major 0건이다. 둘 다 파일을 읽기만 했다.

고친다.

- 이름 칸을 비우거나 꼴이 틀린 이름을 적고 저장하면 "이름을 corp에서 (빈칸)로 바꿀까"를 묻는다(명세 축 Minor). 서버가 그 저장을 거절하므로 아무의 로그인도 풀리지 않는다. 그런 이름이면 묻지 않고 보내 칸 아래의 거절로 알린다. 명세의 표에는 없는 입력이라 PR 본문에 적는다.
- 이름 끝에 빈칸만 더하면 저장 띠는 "로그인이 풀린다"고 하는데 창 없이 저장된다(두 축 모두). 로그인이 풀리는 칸의 목록을 `confirmation.ts` 한 곳에 두고 띠와 창이 같은 판정을 쓴다.
- 로그인이 풀리는 창의 "쓰는 사이트가 없어도 뜬다"와 이름 바꾸기 창의 "취소"·Esc를 보는 시험이 없다(명세 축 Minor).
- `NewAddress`의 불리언 `labelled`(`CODING_STANDARDS.md`의 불리언 칸 줄, 표준 축 Minor).
- 지우기가 빠진 머리 주석 셋과 지우기 시험 머리의 명세 절 이름(표준 축 Minor·Nit, 명세 축 Nit).
- 주소 한 줄의 마크업이 `RegistrationAddresses`와 겹친다(표준 축 판단 항목). `molecules/AddressRow`로 뺐다.

남긴다.

- "지울 수 없다"를 닫고 다시 누르면 "지울까"가 또 뜬다(명세 축 Minor). 명세 "지우기"가 화면의 목록이 아니라 서버의 답이 정한다고 했고, 다시 눌러도 서버가 다시 거절한다. 화면에 사이트를 따로 기억하면 머리의 "쓰는 사이트"와 어긋난다.
- 지우기 창이 사이트의 `DeleteDialog`와 거의 같다(표준 축 판단 항목). `in_use` 갈래가 다르고, 합치면 이 티켓 밖의 사이트 지우기 창을 고쳐야 한다.
- `DeleteAsked`가 넘기기만 한다(표준 축 Nit). 저장해 둔 값이 있는 타입으로 좁히는 자리다.
- 지우기 제목의 조사 "를"과 새 주소 둘의 보이는 라벨은 화면 파일과 다르다. PR 본문에 적는다.

## 반영 뒤 검증 (둘째 세션, 2026-12-26, 커밋 전)

아래는 명령의 출력과 종료 코드로 본 것이다. 디자인 시스템 웹 편집 확인은 이 세션에서도 `continue`였다(`check judge`와 `decide`의 보고).

- 새 시험의 빨강: 고치기 전 코드에서 확인 창 시험이 "3 failed | 26 passed"였다. 빨간 셋은 "이름 끝의 빈칸"(띠 글), 비운 이름, 꼴이 틀린 이름이다.
- 고친 뒤: `widget-admin-pages` 30 파일 409건 통과.
- 변이: `probes/login_server_confirm_mutations.toml`(새 표, 7개)이 모두 기대대로 빨강. 7번은 첫 실행에서 표지를 TOML 리터럴 문자열 안에 이스케이프로 적어 어긋남이었고, 표지를 고쳐 그 번호만 다시 돌렸다. `probes/login_server_edit_screen_mutations.toml`은 원문이 옮겨 간 둘을 새 자리로 고치고 1번과 11번만 돌렸다(둘 다 빨강). 두 표는 이 커밋의 코드에서 돌렸다.
- `pnpm -C web typecheck`, `lint`, `format` 종료 코드 0.
- 위젯 관리 화면 e2e "12 passed", `visual:widget-admin` "148 passed"(`AddressRow`를 뺀 뒤에도 정답 사진을 다시 만들지 않았다).

## 인계

- 제목을 `feature/09-confirm-rename-logout-and-delete (인계함)`으로 바꿨다.
- open-session을 부른다 2026-12-26T04:30:46Z
