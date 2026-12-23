# portal-login-admin 화면

위젯 관리 화면에서 로그인 서버 항목(`CONTEXT.md`)을 등록하고 고치고 지우는 화면과, 사이트 화면에서 그 가운데 하나를 고르는 칸을 그린 완성 화면이다. `/ui-design portal-login-admin`이 Design 아티팩트에 그리고 사용자가 확정한 것을 그 스킬의 7단계가 옮겼다(2026-12-23, 일지 2026-12-23-0519). 규약은 `docs/agents/issue-tracker.md`의 화면 디자인 절이고, 참고한 디자인과 고른 방향과 그린 화면은 시작 프롬프트 `screens-prompt.md`에 있다. 그리며 `frontend-design`과 저장소 규칙이 부딪친 자리는 `.scratch/design-system/design/frontend-design-conflicts.md`의 2026-12-23 행이다.

모두 한 안씩 그렸고 사용자가 열세 화면을 고치지 않고 확정했다("이대로 확정 (추천)"). 고르지 않은 안과 와이어프레임은 없다. 여기 옮긴 것은 화면 파일 열셋과 캔버스 색인 `canvas.json`이다. 디자인 시스템 사본(`ds/agent-os/`)과 형식이 내주는 `support.js`는 아티팩트에만 있어, 여기의 파일만으로는 그려지지 않을 것으로 어림한다(열어 보지 않았다). 화면은 아티팩트에서 본다.

화면을 브라우저로 띄워 확인하지 않았다. 틀의 높이와 줄바꿈은 원고를 읽고 어림했다.

아티팩트에는 디자인 시스템의 글꼴 조각 384개(woff2) 가운데 이 화면들의 글자가 드는 50개만 올렸다. 웹에서 글을 고쳐 다른 글자가 들면 그 글자는 다른 글꼴로 보일 수 있다(어림). 그때는 디자인 시스템 아티팩트의 글꼴 폴더에서 그 조각을 더 올린다.

아래는 화면이 명세에 넘긴 것이다. 화면이 보인 것은 제안이고 결정이 아니다. 명세(`../spec.md`, 2026-12-23)가 모두 답했고, 확정한 화면과 다르게 짓는 자리는 그 명세의 "화면과 다르게 짓는 것"과 "문구"에 있다. 구현은 명세를 따른다. 아래에서 portal-login 명세라고 가리키는 것은 2026-12-17의 판이다. 그 명세에서 위젯 관리 화면에 관한 절은 2026-12-23에 이 기능의 명세로 옮겼다.

- 시작 프롬프트의 "탐색용 가정" 전부. 그 가운데 등록할 주소의 앞부분(위젯 테스트 페이지의 공개 주소)을 화면이 어디서 얻는지는 사용자에게 다시 묻기로 한 것이다(일지 2026-12-22-1236의 "다음". ADR 0070 결정 "이름은 바꿀 수 있다"는 명세가 정한다고만 적었다).
- 시작 프롬프트에 없던 작은 더함 넷.
  - "바꾸기"를 누른 뒤 지금 값으로 돌아가는 단추 "그만두기"(`mk-secret-states.dc.html`).
  - "나머지 설정" 제목 아래의 한 문장이 기본값과 다른 칸의 수와 이름을 말하는 것(`mk-item-more.dc.html`). 펼친 화면에서만 그렸고, 접힌 채로 그렇게 말하는 화면은 없다.
  - 이름을 바꿀 때 저장 띠의 흐린 문장이 "저장하면 로그인해 있던 사람의 로그인이 풀린다."로 바뀌는 것(`mk-rename.dc.html`).
  - 빈 목록이 익명으로만 질문을 받는 사이트에는 로그인 서버가 필요 없다고 말하는 것(`mk-list-empty.dc.html`).
- 키보드 차례, 그리고 "바꾸기"와 "그만두기"와 "복사"를 눌렀을 때의 초점과 읽어 주는 말. 캔버스 메모 `n-item-keys`에 적은 제안이다.
- 그리지 않은 상태. 표에 없는 상태는 모두 그리지 않은 것이다. 두 갈래의 예를 든다.
  - 사이트 화면이 이미 다루는 방식을 따르면 된다고 본 것: 다른 운영자가 그사이 같은 로그인 서버를 저장한 경우, 칸마다의 형식 오류, 저장하지 않고 떠날 때의 확인 창.
  - 명세가 새로 정해야 하는 것: 사이트 화면의 "로그인 서버" 칸에서 등록된 것이 없을 때와 목록을 받지 못했을 때와 주소가 맞지 않을 때(portal-login 명세의 "칸의 상태"와 "맞지 않을 때의 글"은 설정 파일을 말해 그대로 쓸 수 없다), 닫힌 사이트의 넷째 까닭, 공개 주소를 얻지 못해 등록할 주소를 보일 수 없을 때, 위젯 테스트 페이지의 서버 주소를 주지 않은 배포에서의 저장 실패.
- 확정한 화면에 있지만 명세가 그대로 옮기면 틀리는 것. 확정한 뒤 셀프 리뷰가 찾았고, 세부 문구는 명세 차례에 정하기로 했으므로 화면은 고치지 않았다.
  - `mk-item-more.dc.html`의 저장 띠 "저장하면 다음에 로그인하는 사람부터 바뀐다."는 유지 시간을 고칠 때만 맞다. 로그아웃 방식은 로그아웃할 때 읽으므로(portal-login 명세 "로그아웃") 이미 로그인한 사람에게도 바로 바뀐다. 또 그 로그인 서버를 쓰는 사이트가 로그아웃을 "창 없이 부르기"로 두고 있으면 로그인 서버까지 로그아웃되지 않는데, 이 화면에는 그것을 알리는 글이 없다.
  - `mk-save-failed.dc.html`의 "서버가 켜져 있는지 본 뒤 다시 저장한다."는 위젯 테스트 페이지의 서버 주소를 주지 않은 배포에는 맞지 않는다. 같은 화면의 비밀 값 칸은 새 값을 넣었는데도 "바뀜"이 붙어 있지 않다(portal-admin 명세는 바뀐 칸의 라벨 뒤에 붙인다).
  - `Main.dc.html`과 `mk-list-m.dc.html`은 로그인 서버 셋 가운데 `partner` 하나만 비밀 값을 다시 넣어야 하는 것으로 그렸다. 서명 키를 바꾼 직후에는 저장해 둔 비밀 값이 모두 풀리지 않으므로(ADR 0070 결정 "서명 키와 비밀 값") 경고가 여러 개일 때의 모양을 정해야 한다.
  - `mk-site-tab.dc.html`의 "로그인 서버" 칸 도움말에는 고르면 두 주소가 비어 있을 때 채워진다는 문장(portal-login 명세 "문구")이 없다. 이 화면은 `help-center`가 `corp`를 방금 고른 것으로 그렸고, 다른 화면에서는 `help-center`가 이미 `corp`를 쓴다. 예시 값이 어긋난 것이고 뜻은 없다.

사이트 화면(`mk-site-tab.dc.html`)의 오른쪽 미리보기는 portal-admin의 확정한 화면 `mk-site.dc.html`에서 그대로 가져왔다. 지금 코드의 미리보기와 다른 데가 있으면 코드가 맞다.

기준 커밋은 그릴 때 읽은 근거 문서의 커밋이다. 동기화한 커밋은 디자인 시스템 아티팩트의 색인 `lastChange`가 든 커밋이고(`origin/dev`에 있다), 그리기 직전의 올리기는 보낼 것이 없다고 냈다.

| 파일 | 화면 | 근거 문서 | 기준 커밋 | 동기화한 커밋 | 아티팩트 |
|---|---|---|---|---|---|
| `Main.dc.html` | 로그인 서버 목록, 데스크톱 1280px, 표 위에 비밀 값을 다시 넣어야 하는 로그인 서버의 경고 | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-list-empty.dc.html` | 로그인 서버 목록, 처음 배포한 직후(등록된 것이 없음), 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-list-m.dc.html` | 로그인 서버 목록, 모바일 375px(로그인 서버마다 카드) | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-new.dc.html` | 로그인 서버 등록, 아직 아무것도 적지 않음, 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-item.dc.html` | 로그인 서버 하나, 막 열었을 때("나머지 설정"이 접힘), 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-item-more.dc.html` | 로그인 서버 하나, "나머지 설정"을 펼치고 로그아웃을 "로그인 서버에서도 함께"로 고친 뒤(등록할 주소 둘, 저장 띠), 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-item-m.dc.html` | 로그인 서버 하나, 막 열었을 때, 모바일 375px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-item-dark.dc.html` | 로그인 서버 하나, 막 열었을 때, 데스크톱 1280px 다크 | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-secret-states.dc.html` | 비밀 값 칸의 상태 다섯(설정됨, "바꾸기"를 누른 뒤, 로그인 서버 주소나 클라이언트 식별자를 고친 뒤, 다시 넣어야 함, 확인하지 못함) | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-rename.dc.html` | 이름을 바꿔 저장할 때의 경고 창, 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-dialogs.dc.html` | 다른 확인 창 넷(로그인이 풀리는 칸을 고칠 때, 신원 확인 방식을 "로그인"으로 바꿀 때, 쓰이고 있어 지울 수 없을 때, 지울 때) | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-save-failed.dc.html` | 비밀 값을 새로 넣은 저장이 실패했을 때(위젯 테스트 페이지의 서버가 답하지 않음), 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
| `mk-site-tab.dc.html` | 사이트 화면의 "위젯 테스트 페이지" 탭에 선 "로그인 서버" 칸, 고른 직후(로그인 주소와 로그아웃 주소를 채웠다는 글), 데스크톱 1280px | `docs/adr/0070-login-server-entries-live-in-the-widget-side-database-edited-on-the-widget-admin-ui-and-the-client-secret-is-sealed-by-the-test-page-server.md`, `.scratch/portal-login-admin/plan.md`, `.scratch/portal-login/spec.md` | `69dcfced` | `12de4269` | https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc |
