---
paths:
  - "web/apps/admin/**"
---

# 관리 화면 앱 규칙

워크스페이스 공통 기준은 `web-workspace.md`다. 여기는 이 앱에만 걸리는 판단 기준이다. 바인딩과 상류의 루프백, 서버 파일과 Server Actions, `app/`의 import는 시작 래퍼·설정 파일·판정자가 판정하므로 적지 않는다.

- Next 코드를 쓰기 전에 설치본의 해당 가이드(`web/apps/admin/node_modules/next/dist/docs/`)를 읽는다. 이 판은 API, 관례, 파일 구조가 학습 데이터와 다를 수 있고, 가이드의 폐기 안내를 따른다. `next.config.ts`의 `agentRules: false`가 끈 블록의 요지다(ADR 0021).
- Next의 판을 바꾸면 `.scratch/web-admin/probes/admin_relay.mjs`를 다시 돈다. `rewrites`가 빌드에 박히는지, IPv6 목적지를 컴파일하는지, 압축이 꺼졌는지가 판마다 다를 수 있다(ADR 0011의 2026-09-30 이력). 판을 고정한 테스트(`tools/next-version.test.ts`)가 올리는 순간 빨개져 계기를 준다. 결과가 달라졌으면 그 값과 함께 설정이나 ADR 이력을 고친다.
- 서버 데이터를 다시 읽다 실패하면 이미 보인 것을 지우고 실패만 보인다. `web-workspace.md`의 "다시 확인하는 동안 보인 것을 지우지 않는다"는 응답을 기다리는 동안의 일이다. 운영자가 무엇이 꺼져 있는지 모르는 채 옛 값을 믿지 않게 한다(web-admin 스토리 16, 티켓 05에서 사용자가 골랐다). 이 행동은 읽기 골격(`components/organisms/ReadSection`) 한 자리에 있다. 서버 데이터를 읽어 보이는 새 화면은 그 골격을 지나고, 화면마다 페이지 테스트가 이 행동을 고정한다. 화면이 아니라 다른 화면의 판단을 돕는 데 목록을 쓰는 자리도 같다. 승인 묻기의 꺼짐 미리 알림(`components/organisms/ApprovalAsk`)은 목록을 다시 읽다 실패하면 옛 목록을 믿지 않고 미리 알 수 없다고 말한다(티켓 08). 그 목록은 `components/pages/ConversationPage`가 새 대화이거나 기다리는 승인이 있을 때만 읽어 넘긴다(admin-style 티켓 02, admin-login 티켓 11).
- 시간이 흐르는 것만으로 서버를 다시 부르지 않는다(`READ`, web-admin 스토리 35). 주기 읽기의 예외는 대화 화면의 끝 실행(ADR 0063)과 플러그인 목록의 접속 확인, 둘이다. 접속 확인은 켜 둔 원격 MCP 서버와 켜 둔 모델의 행마다 30초마다, 창이 보이는 동안에만 보낸다. 비용이 열어 둔 시간이 아니라 행의 수에 묶이기 때문이다(ADR 0067, 정책은 `hooks/queries/connection`의 `AUTO`). 이 훅은 SWR 기본 동작 셋을 풀고 그 해법은 훅의 머리 주석이 적는다. 이 훅을 바꾸면 `HomePage.connection.test.tsx`의 SWR 셋 사례(`확인하지 못함` 행의 재확인, 날아가는 동안의 새로 고침, 껐다 켠 행)가 빨개지는지 본다. 행마다 읽는 값은 organisms가 읽지 못해 pages의 `RowConnection`이 읽어 `PluginList`의 슬롯으로 넘긴다. 끝 실행은 결말이 없는 동안 3초마다, 창이 보이는 동안에만 읽고, 결말이 서거나 마지막 이벤트 뒤 실행 제한 시간(`GET /auth/me`의 `run_timeout_seconds`)이 지나면 멈춘다. 읽는 대상이 도는 실행 하나라 비용이 읽는 쪽의 수에 묶이지 않고 멈출 때가 정해져 있기 때문이다(정책은 `api/conversation/turns.ts`의 `pollInterval`). 이 훅(`hooks/queries/conversation`의 `useEndRun`)은 `refreshInterval`을 인라인 함수로 주고 그 이유는 훅의 머리 주석이 적는다. 이 훅을 바꾸면 `ConversationPage.test.tsx`의 "도는 실행 이어 보기" 묶음이 빨개지는지 본다. 대화 목록과 실행 패널에는 주기 읽기가 없고, 패널은 끝 실행과 같은 열쇠로 같은 값을 쓴다.
- 평가 화면의 단추는 계정의 권한('평가 관리', '승인 결정')으로 감춘다. 권한을 내는 함수 하나(`components/organisms/permissions.ts`)를 pages가 부르고 organisms는 참·거짓을 props로 받는다. 지금은 두 단계가 모두 참이라, 거짓은 그 함수를 가짜로 바꾼 페이지 시험과 값을 준 스토리로 본다(answer-eval 티켓 16).
- 화면 안의 탭은 주소의 질의에 적는다(`hooks/useAddressQuery`의 `useQueryValue`). 연 화면의 주소를 받은 다른 운영자에게 같은 탭이 열린다.
- 승인 묻기(`components/organisms/ApprovalAsk`)와 다시 보내기와 입력 칸은 최종 사용자의 대화에서 서지 않는다. 그 대화는 보기만 해서 입력 칸 자리에 "최종 사용자의 대화라 이어 가거나 결정할 수 없다"는 한 줄이 서고 기다리는 승인은 기다리는 중이라는 한 줄로 남는다(admin-login 티켓 11). 대화의 첫 실행 시작 이벤트의 주체에 `|`가 들었는지(`components/molecules/principal.ts`의 `isEndUserPrincipal`)로 가르며 서버에 묻지 않는다(end-user-channel 티켓 05). 그 밖의 대화에서는 승인 묻기의 버튼이 서고, 누를 수 있는지는 서버가 로그인한 계정의 권한으로 정한다(admin-login 티켓 09). 입력 칸으로 받는 토큰은 이 앱에 없다. 이 판정은 주체 이름 `<발급자>|<sub>`의 구분자(`src/agent_os/http/sites.py`의 `PRINCIPAL_SEPARATOR`)에 기대는 sdk 계약 밖의 결합이다. 구분자를 바꾸는 결정은 이 조건을 함께 바꾼다.
