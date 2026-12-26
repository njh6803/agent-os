# portal-login-admin 프로브

로그인 서버 항목을 위젯 관리 화면에서 고치는 일의 명세가 근거로 드는 측정 스크립트다. ADR 0070 Consequences "재지 않은 것"이 명세에 넘긴 셋을 잰다. 변이 표 `portal_internal_paths_mutations.toml`은 그 셋과 별개로 티켓 01이 지은 제품 코드의 시험을 겨눈다. 규약은 `docs/agents/issue-tracker.md`의 "프로브와 근거", 짓는 규칙은 `.claude/rules/probes.md`다. 이 폴더의 코드는 시제품이고 제품 코드가 아니다.

## 돌리는 법

저장소 루트에서 한 줄씩 돈다. 첫 줄은 Node 24만 있으면 되고 패키지를 설치하지 않는다. 둘째 줄의 타입 검사는 `pnpm -C web install --frozen-lockfile`이 끝나 있어야 한다. 셋째 줄은 테스트 컨테이너를 띄우고, 넷째 줄은 거기에 데이터베이스 하나를 만들어 쓰고 끝에 지운다.

```sh
node .scratch/portal-login-admin/probes/secret_seal/run.ts
node web/node_modules/typescript/bin/tsc --noEmit -p .scratch/portal-login-admin/probes/secret_seal/tsconfig.json
docker compose -f compose.test.yaml up -d --wait
uv run python .scratch/portal-login-admin/probes/rename_saves.py
```

`run.ts`는 서명 키의 수를(기본 10), `rename_saves.py`는 맞물림마다의 회차 수를(기본 5) 인자로 받는다. 둘 다 표지를 보지 못한 회차가 있거나 결과가 기대와 다르면 종료 코드 1이다. 무엇을 표지로 보는지는 각 파일 머리의 주석이 원천이다.

| 파일 | 재는 것 | 근거로 드는 자리 | 다시 돌 때 | 잰 판 |
|---|---|---|---|---|
| `secret_seal/` | 사이트 토큰을 서명하는 RSA 개인 키에서 대칭 열쇠를 끌어내 비밀 값을 암호화하고 푸는 일을 Node에 내장된 `crypto`만으로 하는 것. 발급자와 클라이언트 식별자를 묶은 값이 둘 가운데 하나라도 달라지면 풀리지 않는 것. 저장하는 값의 길이와, 그 안에 원래 값이 보이지 않는 것 | 명세 "비밀 값의 암호화", ADR 0070 이력 2026-12-23 | 암호화 방식이나 저장하는 값의 꼴을 바꿀 때, Node의 큰 판을 올릴 때 | Node v24.19.0, OpenSSL 3.5.7(2026-12-23, Windows 10) |
| `portal_internal_paths_mutations.toml` | 위젯 테스트 페이지 서버의 안쪽 길 둘의 시험을 겨누는 변이 넷. 상한을 넘는 본문을 처리기에 넘기기, 발급자와 클라이언트 식별자를 그냥 이어 붙여 묶기, 열쇠의 쓰임 이름 바꾸기, 풀리지 않는 항목을 로그에 남기기 | 티켓 01 메모 | `serve.ts`, `secret-seal.ts`, `login-server-internal.ts`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/portal_internal_paths_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-24, 변이 넷 모두 기대대로 빨강(표지 포함). Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_edit_mutations.toml` | 로그인 서버의 고치기와 지우기의 겹친 저장 시험과 비밀 값 시험을 겨누는 변이 아홉. 저장 번호를 다시 견주지 않기, 줄을 잠그지 않기, 이름 겹침을 500으로 내기, 비밀 값을 출력에 남기기, 암호화한 글을 기록에 남기기, 거절할 고치기가 먼저 맡기기, 저장 번호가 다른 고치기가 맡기기, 맡긴 뒤의 409에서 비밀 값을 출력에 남기기, 형이 틀린 본문의 422 설명에 받은 값을 싣기 | 티켓 03 일지 | `login_server_store.py`, `login_server_routes.py`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_edit_mutations.toml`. 테스트 컨테이너가 떠 있어야 한다 | 2026-12-25, 변이 아홉 모두 기대대로 빨강(표지 포함). Python 3.12, Windows 10 |
| `login_server_register_mutations.toml` | 로그인 서버 등록 화면에서 구현 뒤에 쓴 시험을 겨누는 변이 여섯. 등록한 뒤 읽은 목록 비우기, 등록한 뒤 다시 읽지 않기, 사이트가 받지 않는 공개 주소면 등록 막기, 유지 시간 칸이 거절돼도 펼치지 않기, 그 칸의 오류를 그리지 않기, 바뀜을 보는 칸 목록에서 로그아웃 빠뜨리기 | 티켓 07 | `LoginServerEditor.tsx`, `MinutesField.tsx`, `hooks/queries/loginServers`, `lib/login-server-form/`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_register_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-25, 여섯 모두 기대대로 빨강이고 표지가 실렸다. 여섯째의 표지는 첫 실행이 어긋남으로 내어 고친 뒤 그 번호만 다시 돌렸다. Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_edit_screen_mutations.toml` | 로그인 서버 항목을 고치는 화면의 부품 시험을 겨누는 변이 27개. 저장 띠의 글과 충돌·새로 불러오기, 비밀 값 칸의 열고 닫기와 초점, 저장 뒤 다시 채우기, 이름 바꾸기의 주소 갈아 끼우기와 읽어 둔 값 비우기(옛 이름의 항목, 사이트)와 늦게 온 답 뒤의 떠 있는 화면(사이트, 옛 이름, 다른 사이트), 떠날 때 묻기, 저장 중의 잠금, 주소 상자의 자리 | 티켓 08 일지 | `LoginServerPage.tsx`, `LoginServerEditor.tsx`, `SecretField.tsx`, `LoginServerSaveBar.tsx`, `lib/login-server-form/`, `hooks/queries/loginServers/`, `api/operator/loginServers.ts`, `SitePage.tsx`, `hooks/queries/site/`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_edit_screen_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-25, 변이 27개 모두 기대대로 빨강(표지 포함). 커밋 `fc5bec42`에서 돌렸다. Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_list_mutations.toml` | 로그인 서버 목록 화면의 부품 시험을 겨누는 변이 일곱. 알림이 "확인하지 못함"까지 세기, 다시 넣을 것이 없어도 알림 세우기, 다시 읽기에 실패해도 옛 줄 남기기, 다시 받는 동안 줄 지우기, 사이트 이름을 부호화하지 않고 주소에 넣기, 등록 화면과 항목 화면의 주소에서 탐색이 "로그인 서버"를 지금 자리로 보이지 않기 | 티켓 06 | `LoginServerList.tsx`, `WidgetAdminNav.tsx`, `lib/paths.ts`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_list_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-25, 변이 일곱 모두 기대대로 빨강(표지 포함). Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_site_mutations.toml` | 사이트가 로그인 서버를 가리키는 서버 경로의 시험을 겨누는 변이 여섯. 이름 바꾸기가 주소가 바뀐 사이트의 저장 번호만 올리기, 사이트의 저장이 항목의 줄을 직접 잠그기(교착), 쓰는 사이트가 있어도 지우기, 외래 키에 걸린 저장을 422로 바꾸지 않기, 손으로 적은 주소까지 새 이름의 주소로 바꾸기, 익명 사이트의 로그인 서버를 지우지 않기 | 티켓 04 일지 | `site_store.py`, `site_rules.py`, `login_server_store.py`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_site_mutations.toml`. 테스트 컨테이너가 떠 있어야 한다 | 2026-12-25, 변이 여섯 모두 기대대로 빨강(표지 포함). Python 3.12, Windows 10 |
| `login_server_site_screen_mutations.toml` | 사이트 화면과 e2e 준비가 `login_server`를 되돌려 보내는 시험을 겨누는 변이 일곱. 저장 본문이 값을 버리기, 읽은 값을 양식에 담지 않기, 담지 않는 사이트의 값을 비우지 않기, 새 사이트가 고른 채 시작하기, 없는 항목·쓰는 중의 까닭을 글 칸에 붙이기, e2e 본문이 칸을 빠뜨리기 | 티켓 04 일지 | `lib/site-form/`, `SitePage.tsx`, `e2e-stack/src/widget-admin.ts`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_site_screen_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-25, 변이 일곱 모두 기대대로 빨강(티켓 10에서 원문 둘을 옮긴 뒤 다시 돌렸다). Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_site_field_mutations.toml` | 사이트 화면의 "로그인 서버" 칸과 확인 창의 시험을 겨누는 변이 열둘. 신원 확인 방식과 상관없이 칸 두기, 사라진 값을 바뀐 칸으로 세기, 확인 창의 조건 셋(이미 로그인만 받던 사이트, 저장을 눌러도 안 뜨기, 새 사이트 등록)과 취소가 저장을 보내기, 목록을 받기 전에 고를 수 있기, 목록에 없는 저장해 둔 이름 버리기, 받지 못했다는 글 없애기, 거절의 글을 칸에 붙이지 않기, 사라진 칸의 오류 남기기, 칸의 오류에 포커스가 가지 않기 | 티켓 10 일지 | `LoginServerField.tsx`, `LoginOnlyDialog.tsx`, `SiteEditor.tsx`, `lib/site-form/`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_site_field_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-25, 열둘 모두 기대대로 빨강(표지 포함). 여섯째와 열두째는 첫 실행이 어긋남으로 내어 고친 뒤 그 번호와 넷째를 다시 돌렸다. Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_fill_mutations.toml` | 로그인 주소를 저절로 채우는 규칙의 시험을 겨누는 변이 아홉. 손으로 적은 주소 덮어쓰기(둘), 로그인 서버가 그대로인 고침에 채우기, 함께 로그아웃하지 않는 항목·손으로 적은 로그아웃 주소·고르지 않은 사이트에 맞지 않는다는 글 세우기, 두 주소가 비어도 직접 지우라고 알리기, 건드린 칸이 없는 고침이 앞의 글 지우기, 담는다를 바꿀 때 로그인 서버 칸 아래의 알림 자리를 새로 그리기 | 티켓 11 일지 | `lib/site-form/fill.ts`, `state.ts`, `SitePanels.tsx`나 `SitePage.login-fill.test.tsx`를 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_fill_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-25, 아홉 모두 기대대로 빨강(표지 포함). Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_confirm_mutations.toml` | 로그인 서버를 저장하기 앞의 확인 창과, 머리와 두 창이 화면이 새로 읽은 쓰는 사이트를 따르는 것과, 확인 창 밖에서 적은 글의 앞뒤를 서버가 떼는 글자대로 떼는 것의 시험을 겨누는 변이 열셋. 창이 뜨는 조건(명세 "저장 띠와 확인 창"의 표)을 빼거나 넓히기 여섯, 취소가 고친 값을 버리기 하나, 머리·지우기 창·이름 바꾸기 창이 처음 받은 쓰는 사이트를 쓰기 셋, 등록할 주소·저장 실패의 글·요약을 `trim()`으로 되돌리기 셋 | 티켓 09 일지 | `lib/login-server-form/`의 `confirmation.ts`·`addresses.ts`·`state.ts`·`summary.ts`, `LoginServerEditor.tsx`, `SaveConfirmDialog.tsx`나 `LoginServerPage.confirm.test.tsx`, `LoginServerPage.delete.test.tsx`, `server-trim.test.ts`를 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_confirm_mutations.toml`. 네트워크를 타지 않는다 | 2026-12-26, 앞의 열은 기대대로 빨강(8번의 표지는 고친 뒤 그 번호만 다시 돌렸다). 같은 날 더한 셋도 기대대로 빨강이고 13번은 원문을 고친 뒤 그 번호만 다시 돌렸다. 9번은 원문을 옮겨 적은 뒤 다시 돌렸다. Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `rename_saves.py` | 로그인 서버의 이름을 바꾸는 저장 하나가 항목과 사이트 여러 줄을 한 트랜잭션에서 고칠 때, 겹쳐 들어온 사이트 저장·항목 저장·지우기가 앞선 저장을 덮거나 없는 항목을 가리키는지. 표와 저장은 시제품이고, 그 밑의 표는 제품의 마이그레이션 0002까지 올린 것이다 | 명세 "이름 바꾸기"와 "데이터베이스", ADR 0070 이력 2026-12-23 | 항목을 가리키는 값이나 잠그는 차례를 바꿀 때 | PostgreSQL 18.7(테스트 컨테이너, 2026-12-23) |
| `portal_reads_login_servers_mutations.toml` | 위젯 테스트 페이지 서버가 로그인 서버를 받아 읽는 일의 시험을 겨누는 변이 13. 목록에 없는 이름, 칸의 형, 비밀 값을 미리 풀기·암호화한 글 남기기·묶는 값 뒤바꾸기, 요청 사이의 기억, 두 표의 격리 수준, 항목과 사이트의 차례 | 티켓 05 | `widget-admin.ts`, `login-server.ts`, `site-gate.ts`, `portal_settings.py`, `database.py`나 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/portal_reads_login_servers_mutations.toml`. pytest 변이는 테스트 컨테이너가 필요하다. 네트워크를 타지 않는다 | 2026-12-25, 13개 모두 기대대로 빨강(표지 포함. 전체 실행 뒤 표지를 채운 일곱은 그 자리에서 다시 돌렸다). Node v24.19.0, Vitest 5.0.2, PostgreSQL 18(테스트 컨테이너), Windows 10 |
| `login_server_closed_mutations.toml` | 로그인 서버를 고르지 않은 사이트를 닫는 판정 시험 가운데 여는 쪽 사례를 겨누는 변이 둘(익명 사이트도 닫기, 로그인 서버를 골라도 로그인을 받는 사이트를 닫기)과, 사이트 하나의 물음이 로그인 서버 이름을 싣지 않는 변이 하나 | 티켓 12 | `site-check.ts`나 `site_routes.py`의 `_to_check`, 그 시험을 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_closed_mutations.toml`. 셋째는 테스트 데이터베이스가 떠 있어야 한다. 네트워크 밖으로는 나가지 않는다 | 2026-12-25, 셋 모두 기대대로 빨강(표지 포함). Node v24.19.0, Vitest 5.0.2, Windows 10 |
| `login_server_e2e_mutations.toml` | 로그인 서버 등록부터 위젯 테스트 페이지에 사이트가 뜨기까지 가는 브라우저 시험이 막는 것 둘을 겨누는 변이 둘. 등록이 비밀 값을 다른 칸에도 남김, 위젯 테스트 페이지 서버에 로그인 서버 항목을 싣지 않음 | 티켓 13 | `login_server_routes.py`, `portal_settings.py`나 `login-server.e2e.ts`를 고칠 때. `PYTHONUTF8=1 uv run python tools/mutate.py .scratch/portal-login-admin/probes/login_server_e2e_mutations.toml`. Docker와 테스트 데이터베이스가 떠 있어야 한다. 네트워크 밖으로는 나가지 않는다 | 2026-12-26, 기준 실행 초록이고 둘 다 기대대로 빨강(표지 포함). Playwright 1.63.0, Node v24.19.0, Windows 10 |

## 결과

2026-12-23에 돌렸다. 두 스크립트 모두 종료 코드 0이고, 측정이 아닌 회차와 기대와 다른 회차는 없었다.

### 암호화 (`secret_seal/`, 560회차)

방식은 이렇다. 개인 키의 PKCS#8 DER 바이트에서 HKDF-SHA-256으로 쓰임 이름을 넣어 32바이트 열쇠를 끌어낸다. AES-256-GCM으로 암호화하고, 값마다 12바이트 임의 값(nonce)을 새로 만든다. 발급자와 클라이언트 식별자는 JSON 배열로 적어 암호문에 묶는다(AAD, 암호문에 싣지 않고 풀 때 같은지만 보는 값). 저장하는 글은 `v1.` 뒤에 nonce, 암호문, 확인 값을 이어 base64url로 적은 것이다.

| 본 것 | 결과 |
|---|---|
| 같은 개인 키를 세 가지 글(PKCS#8, PKCS#1, 줄 끝이 CRLF)로 적어도 같은 열쇠가 난다 | 10/10 |
| 쓰임 이름이 다르면 다른 열쇠가 난다 | 10/10 |
| 암호화한 값을 같은 짝으로 풀면 원래 값이다 | 40/40 |
| 같은 값을 두 번 암호화하면 저장하는 글이 다르다 | 40/40 |
| 발급자가 다르면, 발급자 끝에 `/` 하나가 더 있으면, 클라이언트 식별자가 다르면 풀리지 않는다 | 갈래마다 40/40 |
| 서명 키가 다르면, 쓰임 이름이 다르면 풀리지 않는다 | 갈래마다 40/40 |
| nonce, 암호문, 확인 값에서 한 비트가 바뀌면 풀리지 않는다 | 갈래마다 40/40 |
| 끝 네 바이트가 잘리면 풀리지 않는다 | 20/20 |
| 이어 붙이면 같은 글이 되는 다른 짝(경계만 다른 짝)으로는 풀리지 않는다 | 40/40 |
| 대조: 두 값을 그냥 이어 붙여 묶으면 경계만 다른 짝으로 풀린다 | 40/40 |
| 저장하는 글에 원래 값이 보이지 않는다(원래 글 그대로와, 원래 글을 base64url로 적은 것으로 찾았다. 한 글자짜리 값은 우연히 들 수 있어 뺐다) | 30/30 |
| 다른 프로세스가 개인 키 파일만 읽어 풀 수 있다(다른 키 파일로는 풀지 못하는 것을 함께 봤다) | 10/10 |

풀리지 않는 것을 본 회차는, 같은 글이 올바른 짝과 열쇠로는 풀리고 거부의 까닭이 확인 값이 맞지 않는다는 Node의 글일 때만 측정으로 셌다. 암호화하는 값은 네 가지(한 글자, 72바이트, 한글과 그림 글자, 2,000바이트)다. 비밀 값이 72바이트면 저장하는 글은 137자, 2,000바이트면 2,707자다.

### 겹친 저장 (`rename_saves.py`, 맞물림 열다섯 × 5회차 = 75회차)

앞선 저장을 커밋 직전이나 줄을 잠근 직후에 세워 두고 뒤의 저장을 보냈다. 뒤의 연결이 앞의 연결을 기다린다고 `pg_blocking_pids`가 답한 회차만 측정으로 셌다. 기다리지 않는 것을 보는 갈래(표의 아홉째 줄)는 거꾸로, 앞의 저장이 아직 커밋하지 않은 동안 뒤의 저장이 끝난 회차만 셌다.

| 앞선 저장 → 뒤의 저장 | 뒤의 저장 | 남은 것 |
|---|---|---|
| 이름 바꾸기 → 옛 화면의 사이트 저장(주소를 화면이 채운 것, 손으로 적은 것, 빈 것 셋) | 저장 번호가 달라 거절 | 사이트는 새 이름을 가리킨다. 화면이 채운 주소만 새 이름으로 바뀌었다 |
| 사이트 저장 → 이름 바꾸기 | 저장됨 | 사이트 저장의 값 위에 이름만 바뀌었다 |
| 사이트가 다른 항목으로 떠나는 저장 → 이름 바꾸기 | 저장됨 | 떠난 사이트는 건드리지 않았다 |
| 사이트가 그 항목을 고르는 저장 → 이름 바꾸기 | 저장됨 | 막 고른 사이트까지 새 이름이 됐다 |
| 이름 바꾸기 → 사이트가 옛 이름을 고르는 저장 | 외래 키가 거절 | 사이트는 그대로다 |
| 지우기 → 사이트가 그 항목을 고르는 저장 | 외래 키가 거절 | 사이트는 그대로다 |
| 사이트가 그 항목을 고르는 저장 → 지우기 | 쓰는 사이트가 있어 거절 | 항목이 남았다 |
| 같은 저장 번호를 든 항목 저장 둘 | 저장 번호가 달라 거절 | 앞선 저장만 남았다 |
| 항목 저장 → 고른 값을 바꾸지 않는 사이트 저장 | 기다리지 않고 저장됨 | 둘 다 남았다 |
| 사이트 저장(항목의 줄을 잠그지 않는다) → 이름 바꾸기 | 저장됨 | 교착이 없었다 |
| 대조: 사이트 저장(항목의 줄을 직접 잠근다) → 이름 바꾸기 | 교착 | 데이터베이스가 둘 가운데 하나를 끊었다 |

나머지 둘은 겹침이 아니라 차례다. 이름을 바꾼 뒤 옛 이름으로 다른 항목을 등록하고, 바꾸기 전에 연 화면이 사이트를 저장했다. 이름이 실제로 바뀌어 사이트가 새 이름을 가리키는 것을 본 회차만 측정으로 셌다.

- 이름을 바꿀 때 그 항목을 쓰는 사이트 모두의 저장 번호를 올리면, 옛 화면의 저장이 거절됐다(5/5).
- 대조: 주소가 바뀐 사이트의 번호만 올리면, 주소를 손으로 적은 사이트의 옛 저장이 지나가 새로 등록된 다른 항목을 가리켰다(5/5).

## 결과를 본 뒤 바꾼 기준

- `run.ts`에서 "저장하는 글에 원래 값이 보이지 않는다"의 대조를 바꿨다. 첫 판은 찾는 글이 여덟 자를 넘는지만 봐서, 찾는 방법이 틀려도 지나갔다. 지금 판은 암호화하지 않고 같은 자리에 둔 값에서 같은 찾기가 원래 값을 찾아내는 회차만 측정으로 센다. 고친 뒤 전체를 다시 돌렸고 결과는 같았다.
- `portal_reads_login_servers_mutations.toml`은 첫 실행에서 "항목의 차례를 데이터베이스의 언어 정렬에 맡김"이 초록이었다. 시험 데이터베이스의 기본 정렬(`en_US.utf8`)이 `mid-corp`와 `midcorp`를 `C` 정렬과 같은 차례로 세우는 것을 `psql`로 손으로 본 뒤, 시험의 이름을 `mid-corp`와 `midas`로 바꿨다(사이트 차례 시험도 같은 까닭). 첫 실행에 표지가 없던 변이와 10번의 표지는 실패 출력을 본 뒤 넣거나 바꿨고, 그 일곱을 다시 돌렸다.

## 돌려 보지 않은 것

- 다른 운영체제와 다른 판의 Node. 위젯 테스트 페이지의 이미지(Linux)에서는 돌리지 않았다.
- 그 항목을 쓰지 않던 사이트의 옛 화면. 옛 이름을 다시 등록한 뒤의 저장은 그 항목을 쓰던 사이트로만 돌렸다. 쓰지 않던 사이트의 저장 번호는 오르지 않는다.
- 표에 없는 맞물림. 두 항목의 이름을 서로 바꾸려는 저장 둘, 새 사이트를 등록하며 항목을 고르는 저장, 셋 이상이 겹친 저장은 돌리지 않았다.
- 로그아웃 주소. `rename_saves.py`의 이름 바꾸기는 사이트의 로그인 주소만 새 이름으로 고친다. 제품은 로그아웃 주소도 같은 문장에서 고친다.
- 제품 코드. 두 스크립트의 암호화와 저장은 시제품이고, 제품 코드는 이 기능의 티켓이 짓고 자기 시험으로 본다.
- 프로브의 개인 키는 2048비트다. 실제 배포의 키 길이마다 돌리지는 않았다.
