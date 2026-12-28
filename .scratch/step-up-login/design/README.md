# step-up-login 화면

로그인하지 않고 질문하던 최종 사용자가 로그인 요구(`CONTEXT.md`)가 걸린 도구에 닿았을 때 위젯이 보이는 안내와, 로그인하고 돌아온 뒤의 대화와, 관리 화면이 대화 넘겨받기를 알리는 나눔 줄을 그린 완성 화면이다. `/ui-design step-up-login`이 Design 아티팩트에 그리고 사용자가 고르고 확정한 것을 그 스킬의 7단계가 옮겼다(2026-12-28, 일지 2026-12-28-2035). 규약은 `docs/agents/issue-tracker.md`의 화면 디자인 절이고, 참고 디자인의 답과 그린 화면과 가정은 시작 프롬프트 `screens-prompt.md`에 있다. 그리며 `frontend-design`과 저장소 규칙이 부딪친 자리는 `.scratch/design-system/design/frontend-design-conflicts.md`의 2026-12-28 행이다.

갈래 셋(로그인 안내의 모양, 돌아온 뒤의 대화, 관리 화면의 표시)을 세 안씩 그려 사용자가 골랐고, 고른 안으로 그린 완성 화면 여덟을 고치지 않고 확정했다("이대로 확정 (추천)"). 여기 옮긴 것은 그 여덟과 캔버스 색인 `canvas.json`이다. 색인이 가리키는 갈래 아트보드 아홉(`ch-ask-1`~`3`, `ch-after-1`~`3`, `ch-admin-1`~`3`)은 옮기지 않았고 아티팩트에서 본다. 디자인 시스템 사본(`ds/agent-os/`)과 형식이 내주는 `support.js`도 아티팩트에만 있어, 여기의 파일만으로는 그려지지 않을 것으로 어림한다(열어 보지 않았다).

화면을 브라우저로 띄워 확인하지 않았다. 틀의 높이와 줄바꿈은 원고를 읽고 어림했다. 위젯은 높이 560px로 그렸고, 완성 1의 둘째와 셋째, 완성 5의 둘째는 대화가 그 높이를 넘어 맨 아래로 스크롤된 모습이라 첫 질문의 윗부분이 잘려 보인다(어림).

아티팩트에는 디자인 시스템의 글꼴 조각 384개(woff2) 가운데 이 화면들의 글자가 드는 47개만 올렸다. 웹에서 글을 고쳐 다른 글자가 들면 그 글자는 다른 글꼴로 보일 수 있다(어림). 그때는 디자인 시스템 아티팩트의 글꼴 폴더에서 그 조각을 더 올린다.

## 명세에 넘기는 것

화면이 보인 것은 제안이고 결정이 아니다.

- 시작 프롬프트의 "탐색용 가정" 전부. 단추의 글, 안내의 본문, 한 줄의 글, 포커스가 가는 곳, 이벤트 칸의 이름이 든다.
- 같은 질문이 한 번만 보이는 것은 지금의 "다시 보내기"와 다른 규칙이다. 지금은 다시 보낸 질문이 새 교환으로 아래에 붙고 실패한 교환이 남는다(`web/packages/widget-ui/src/lib/conversation.ts`를 읽었다). 교환을 어떻게 들고 저장할지, 페이지를 다시 열어도 그 한 줄이 남는지를 명세가 정한다.
- 그리지 않은 상태.
  - 로그인하고 돌아왔는데 사이트의 토큰에 로그인 확인 표시가 없을 때. 표시가 없으면 다시 보내지 않으므로(ADR 0061 Consequences "ADR 0060의 다시 보내기와 넘겨받기"), 사이트가 이름이나 `signedIn`을 함께 답했으면 위쪽 줄은 로그인된 모습인데 "로그인이 필요합니다"와 단추가 그대로 남는다. 이미 로그인한 사람에게는 맞지 않는 말이다.
  - 다시 보낸 실행이 또 로그인 요구로 끝났을 때. ADR 0060은 되풀이하지 않는다고만 정했다.
  - 다른 질문을 보내 지난 안내가 된 뒤(완성 1의 넷째) 위쪽 줄의 단추로 스스로 로그인했을 때. 이름이 선 줄 아래에 "이 질문에 답하려면 로그인이 필요합니다"가 남는다.
  - 다시 보낸 실행이 다른 까닭으로 실패했을 때 한 줄과 실패 알림이 함께 서는 모습.
  - 관리 화면에서 로그인 전 실행들이 읽는 상한을 넘거나 깨져 넘겨받은 첫 실행이 맨 위에 설 때의 나눔 줄.
  - 관리 화면의 대화 목록. 지금 코드는 줄마다 첫 실행의 주체를 보이므로(`src/agent_os/core/conversations.py`의 `_line`을 읽었다) 넘겨받은 대화의 줄에는 로그인한 사람이 아니라 익명 주체가 보인다. 로그인 요구로 끝난 실행은 아무도 이어 가지 않은 끝이라 목록에 따로 한 줄로 선다(같은 파일의 "끝"). 이대로 둘지 명세가 정한다.
- 로그인 요구로 끝난 실행은 대화의 고리에 들지 않으므로(ADR 0060 "닿았을 때"), 관리 화면의 이 대화에는 그 실행이 보이지 않는다. 완성 6은 그래서 익명 주체의 실행 다음에 바로 나눔 줄과 다시 보낸 실행이 온다.
- 완성 8의 칸 이름 "넘겨받은 주체"와 `taken_over_principal`, 그리고 넘겨받지 않은 실행에서 그 칸이 `null`로 보일지. 같은 값을 완성 6과 7의 나눔 줄은 "로그인 전 주체"라 부른다. 하나로 맞출지도 정한다.
- 완성 3의 카드는 자물쇠 대신 정보 아이콘을 쓰고, 화면 읽기 프로그램이 읽는 카드의 이름은 로그인할 수 없는 사이트인데도 "로그인 안내"다. 아이콘은 제안이고, 이름은 바꿔야 한다.
- 화면이 지금 코드와 다른 자리 셋. 모두 코드가 맞고, 화면은 확정한 그대로 두었다.
  - 완성 6과 8은 대화 본문의 최대 폭을 760px로 그렸다. 코드는 880px이다(`max-w-content`, `web/packages/ui/src/styles/theme.css`).
  - 완성 8의 입력 토큰 수 "1,012"는 코드에서 쉼표 없이 "1012"로 보인다(`web/apps/admin/components/organisms/EventItem.tsx`의 `asText`를 읽었다).
  - 완성 8의 `shortcuts`는 `null`이지만, 앞 실행이 있는 실행에는 에이전트마다의 마지막 실행을 적은 지도가 온다(`src/agent_os/core/continuation.py`의 `shortcuts_after`를 읽었다. 앞 실행에 지도가 없는 옛 대화만 없음이다).
- 화면끼리 다른 자리 하나. 완성 6의 첫 실행은 "도구 1개를 불렀다"를 보이는데, 위젯 화면의 같은 교환에는 도구 줄이 없다. 예시 값이 어긋난 것이고 동작의 제안이 아니다.
- 완성 5의 돌아온 뒤 화면은 포커스가 입력창에 있는 모습만 보인다. 안내의 단추에 포커스가 없었던 사람의 포커스는 옮기지 않는다.

기준 커밋은 그릴 때 읽은 근거 문서의 커밋이다. 동기화한 커밋은 디자인 시스템 아티팩트의 기록이 든 커밋이고, 그리기 직전의 올리기는 보낼 것이 없다고 냈다.

| 파일 | 화면 | 근거 문서 | 기준 커밋 | 동기화한 커밋 | 아티팩트 | 고른 안 |
|---|---|---|---|---|---|---|
| `mk-01-ask.dc.html` | 완성 1 로그인 안내의 상태 넷, 위젯 320px 넷: 누르기 전, 단추를 누른 뒤, 새 창을 열지 못했을 때, 로그인하지 않고 다른 질문을 보낸 뒤 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `docs/adr/0061-widget-draws-login-state-notice-and-dark-mode-switch-and-reads-per-site-widget-settings-from-a-widget-side-server.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 로그인 안내: 안 1 대화 안의 카드 |
| `mk-02-after.dc.html` | 완성 2 로그인하고 돌아온 뒤, 위젯 320px 셋: 다시 보낸 질문의 출력을 기다리는 중, 출력이 나온 뒤, 안내 없이 스스로 로그인하고 물은 뒤 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `docs/adr/0061-widget-draws-login-state-notice-and-dark-mode-switch-and-reads-per-site-widget-settings-from-a-widget-side-server.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 돌아온 뒤: 안 2 한 줄로 줄기 |
| `mk-03-no-login.dc.html` | 완성 3 로그인을 제공하지 않는 사이트의 단추 없는 안내, 위젯 320px 둘: 안내가 뜬 뒤, 이어서 다른 질문을 한 뒤 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `docs/adr/0061-widget-draws-login-state-notice-and-dark-mode-switch-and-reads-per-site-widget-settings-from-a-widget-side-server.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 로그인 안내: 안 1 대화 안의 카드 |
| `mk-04-dark.dc.html` | 완성 4 다크, 위젯 320px 둘: 로그인 안내, 출력이 나온 뒤 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `docs/adr/0061-widget-draws-login-state-notice-and-dark-mode-switch-and-reads-per-site-widget-settings-from-a-widget-side-server.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 로그인 안내: 안 1 대화 안의 카드, 돌아온 뒤: 안 2 한 줄로 줄기 |
| `mk-05-focus.dc.html` | 완성 5 키보드 포커스와 읽는 차례, 위젯 320px 셋: 안내의 단추, 새 창을 열지 못했을 때의 링크, 돌아온 뒤의 입력창 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `docs/adr/0061-widget-draws-login-state-notice-and-dark-mode-switch-and-reads-per-site-widget-settings-from-a-widget-side-server.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 로그인 안내: 안 1 대화 안의 카드, 돌아온 뒤: 안 2 한 줄로 줄기 |
| `mk-06-admin.dc.html` | 완성 6 관리 화면의 대화, 데스크톱 1280px: 익명 주체의 실행과 로그인 주체의 실행 사이의 나눔 줄 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 관리 화면: 안 1 두 실행 사이의 나눔 줄 |
| `mk-07-admin-m.dc.html` | 완성 7 관리 화면의 대화, 모바일 375px: 나눔 줄 아래의 주체 이름이 줄바꿈한 모습 | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 관리 화면: 안 1 두 실행 사이의 나눔 줄 |
| `mk-08-panel.dc.html` | 완성 8 관리 화면의 실행 패널, 데스크톱 1280px: 넘겨받은 첫 실행의 시작 이벤트에 는 칸 "넘겨받은 주체" | `docs/adr/0060-login-requirement-ends-an-unverified-run-and-the-login-principal-takes-over-the-anonymous-conversation.md`, `.scratch/step-up-login/plan.md`, `.scratch/step-up-login/design/screens-prompt.md` | `2dabdfdb` | `agent-os main@12de4269` | https://claude.ai/artifact/3rBzceQpUqGV92LeZdN8gf | 관리 화면: 안 1 두 실행 사이의 나눔 줄 |
