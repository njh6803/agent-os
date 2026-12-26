# 로그인 서버 항목 화면의 시작 프롬프트 (portal-login-admin)

위젯 관리 화면에서 로그인 서버 항목(위젯 테스트 페이지가 로그인을 맡기는 회사의 로그인 서버 하나를 이름 붙여 등록해 둔 것, `CONTEXT.md`)을 등록하고 고치고 지우는 화면을 명세 전에 그린다. 그리는 일과 옮기는 일은 `/ui-design portal-login-admin`이 하고, 사람은 그린 화면을 확정한다.

## 근거

- `docs/adr/0070-*.md`(로그인 서버 항목을 화면에서 고친다)의 결정 전체. 그릴 것은 결정 "화면"이 정했다.
- `.scratch/portal-login-admin/plan.md`(기능 계획).
- `.scratch/portal-login/spec.md`의 항목의 칸과 기본값, "사이트가 쓰는 로그인 서버를 고르는 칸", "로그인 주소와 로그아웃 주소를 저절로 채운다", "문구". 다만 "설정 파일"을 말하는 문장은 ADR 0070이 바꿨으므로 그대로 쓰지 않는다.
- 틀과 겉모습은 확정한 위젯 관리 화면이다. `.scratch/portal-admin/design/`의 화면과 `web/apps/widget-admin-ui/`의 지금 코드.
- `.scratch/portal-login/design/screens-prompt.md`는 파일 방식일 때의 기록이라 쓰지 않는다.

## 참고 디자인

사용자가 "비슷한 제품을 조사"를 골랐다(2026-12-23, 일지 2026-12-23-0519). 앞의 네 제품은 공개 저장소의 화면 코드를, 뒤의 둘은 공개 안내 글을 2026-12-23에 읽었다. 화면을 켜 보지는 않았다.

| 제품 | 읽은 것 | 가져올 규칙 |
|---|---|---|
| ZITADEL | [provider-oidc.component.html](https://github.com/zitadel/zitadel/blob/main/console/src/app/modules/providers/provider-oidc/provider-oidc.component.html), [provider-next.component.html](https://github.com/zitadel/zitadel/blob/main/console/src/app/modules/providers/provider-next/provider-next.component.html) | 양식 위의 상자에 등록할 주소를 복사 단추와 함께 둔다. 이름·주소·식별자·비밀 값만 먼저 보이고 나머지는 접는다 |
| Keycloak | [OIDCGeneralSettings.tsx](https://github.com/keycloak/keycloak/blob/main/js/apps/admin-ui/src/identity-providers/add/OIDCGeneralSettings.tsx), [RedirectUrl.tsx](https://github.com/keycloak/keycloak/blob/main/js/apps/admin-ui/src/identity-providers/component/RedirectUrl.tsx) | 등록할 주소가 적고 있는 이름을 따라 바뀐다. 만든 뒤 이름 칸을 잠그는 것은 가져오지 않는다 |
| Grafana | [SecretInput.tsx](https://github.com/grafana/grafana/blob/main/packages/grafana-ui/src/components/SecretInput/SecretInput.tsx), [ProviderConfigForm.tsx](https://github.com/grafana/grafana/blob/main/public/app/features/auth-config/ProviderConfigForm.tsx) | 저장한 비밀 값은 상태만 보이고, 옆의 단추를 눌러야 빈 칸이 열린다 |
| Supabase | [CreateOrUpdateCustomProviderSheet.tsx](https://github.com/supabase/supabase/blob/master/apps/studio/components/interfaces/Auth/CustomAuthProviders/CreateOrUpdateCustomProviderSheet.tsx) | 가져오지 않는다. 비밀 값 칸을 늘 열어 두고 등록할 주소를 맨 아래에 둔다 |
| Auth0 | [OIDC 연결 안내](https://auth0.com/docs/authenticate/identity-providers/enterprise-identity-providers/oidc) | 이름은 한 번 정하면 못 바꾼다고 칸 옆에 적는다. 이 저장소는 바꿀 수 있으므로 저장 전 경고로 대신한다 |
| Cloudflare | [Generic OIDC 안내](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/generic-oidc/) | 선택 칸을 꼭 채울 칸과 따로 묶는다. 고칠 때 비밀 값을 다시 넣지 않으면 저장된 값이 남는다(명령줄 절차에 관한 설명이다) |

사용자가 고른 방향이다(같은 일지).

1. **꼭 적을 칸만 먼저.** 등록할 주소와 꼭 적을 칸 넷(이름, 로그인 서버 주소, 클라이언트 식별자, 비밀 값)만 보이고, 기본값이 있는 나머지는 "나머지 설정"을 눌러야 펼쳐진다.
2. **"설정됨"과 바꾸기 단추.** 평소에는 칸 대신 상태와 "바꾸기"만 보이고, 누르면 빈 칸이 열린다.
3. **피할 것.** 이름을 바꾸지 못하는 것처럼 보이는 모양.

가져오지 않을 것: 로고, 브랜드 색, 글꼴, 화면 구성의 복제, ADR 0070에 없는 기능(연결 확인 단추, 켜고 끄기, 주소를 적으면 나머지를 저절로 채우기, 비밀 값 보기).

## 지킬 것

- 틀: 옆 탐색 256px, 본문 최대 폭 960px, 칸의 최대 폭 440px, 표, 아래에 붙는 저장 띠, 가운데 확인 창(최대 폭 480px)은 확정한 화면과 같다. 색은 쓰임새 토큰만 쓴다. 이름, 주소, 식별자, 시각은 고정폭이다. 그림자는 확인 창과 메뉴에만 있다.
- 상태는 아이콘과 글로 함께 보인다. 색만으로 가르지 않는다.
- 버튼은 보조 먼저, 주 나중이고 한 영역에 주 버튼 하나다. 위험 버튼은 "지우기"에만 쓴다.
- 비밀 값은 저장한 뒤 어디에도 다시 보이지 않는다. 점으로 가린 가짜 값도 그리지 않는다(길이를 알려 주는 것처럼 보인다).
- 이름 칸은 다른 칸과 똑같은 칸이다. 잠금 아이콘도 회색 바탕도 쓰지 않는다.
- 접힌 "나머지 설정"은 지금 값을 한 문장으로 함께 보인다. 접힌 칸의 값을 눌러 봐야만 안다는 약점을 줄인다.
- 용어: 로그인 서버, 로그인 서버 항목, 신원 확인 방식, 위젯 관리 화면, 위젯 테스트 페이지. 화면의 제목과 단추에서는 "로그인 서버"로 줄인다. 회사 담당자의 화면과 짝을 맞출 수 있게 칸 이름 뒤 괄호에 원래 이름(Issuer, Client ID, Client Secret, Redirect URI)을 적는다.
- 로그인 방식(`oidc` 하나)은 고를 것이 없어 칸을 그리지 않는다. portal-ldap-login이 방식을 더하면 등록할 때 방식을 먼저 고르는 자리가 이름 위에 설 수 있어야 한다. 메모로만 적는다.

## 그릴 화면

안을 고를 화면은 없다. 양식의 짜임과 비밀 값 칸을 사용자가 그리기 전에 이미 골랐고, 나머지는 확정한 틀을 따른다. 그래서 와이어프레임 차례도 두지 않고 모두 완성 화면 한 안씩 그린다. 폭을 적지 않은 것은 1280이다.

1. **로그인 서버 목록.** 옆 탐색에 새 항목 "로그인 서버"(아이콘 lock)가 "사이트"와 "테스트" 사이에 서고 골라져 있다. 제목과 개수, 흐린 한 줄, "새로 고침"과 "로그인 서버 등록". 표의 칸은 이름, 로그인 서버 주소, 비밀 값(상태), 쓰는 사이트, 마지막으로 바꾼 때. 비밀 값을 다시 넣어야 하는 항목이 있으면 표 위에 경고 알림이 선다.
2. **빈 목록.** 처음 배포한 직후다. 로그인 서버가 왜 필요한지와 등록 단추.
3. **목록, 375.** 표 대신 항목마다 한 덩이.
4. **로그인 서버 등록.** 아직 아무것도 적지 않았다. 등록할 주소 자리는 이름을 적으면 주소가 나온다고 말하고 복사 단추는 아직 없다. 비밀 값 칸은 처음부터 열려 있다. 저장 띠는 "새 로그인 서버", "취소", "등록".
5. **로그인 서버 하나.** `corp`를 막 열었다. 등록할 주소 상자, 이름, "회사에서 받은 값" 셋, 접힌 "나머지 설정". 저장 띠는 없다.
6. **나머지 설정을 펼치고 고쳤을 때.** 로그아웃을 "로그인 서버에서도 함께"로 바꿔 등록할 주소가 둘이 됐다. 저장 띠에 바뀐 칸의 수.
7. **로그인 서버 하나, 375.**
8. **로그인 서버 하나, 다크.**
9. **비밀 값 칸의 상태 다섯.** 설정됨 / 바꾸기를 누른 뒤 / 다시 넣어야 함 / 확인하지 못함 / 로그인 서버 주소를 고쳐 새로 넣어야 함.
10. **이름을 바꿔 저장할 때의 경고 창.** 로그인이 풀린다, 새 주소를 등록할 때까지 로그인하지 못한다(새 주소와 복사 단추), 사이트의 주소를 함께 고친다의 셋.
11. **다른 확인 창 넷.** 로그인이 풀리는 칸을 고칠 때, 쓰이고 있어 지울 수 없을 때, 지울 때, 신원 확인 방식을 "로그인"으로 바꿀 때.
12. **저장하지 못했을 때.** 비밀 값을 새로 넣고 저장했는데 위젯 테스트 페이지의 서버가 답하지 않았다.
13. **사이트 화면의 "위젯 테스트 페이지" 탭.** 신원 확인 방식 아래의 "로그인 서버" 칸, 로그인 주소와 로그아웃 주소를 저절로 채웠다고 알리는 글.

## 탐색용 가정

결정이 아니다. 명세가 정한다.

- 예시 값: 공개 주소 `https://agent.example.com`, 로그인 서버 `corp`·`partner`·`lab`, 계정 `ops-lead`·`kim.dev`, 시각. 등록할 주소를 화면에 보이려면 화면이 공개 주소를 알아야 하는데, 어디서 얻는지는 명세가 사용자에게 묻기로 했다(일지 2026-12-22-1236의 "다음"). ADR 0070 결정 "이름은 바꿀 수 있다"는 명세가 정한다고만 적었다.
- 화면의 주소는 목록 `/login-servers`, 등록 `/login-servers/new`, 하나 `/login-servers/<이름>`으로 본다.
- 모든 문구. ADR 0070이 뜻을 정한 것(비밀 값의 세 상태, 이름을 바꿀 때의 셋, 약 2분 30초)도 낱말은 제안이다.
- 목록의 "쓰는 사이트" 칸과 하나 화면 머리의 "쓰는 사이트". ADR 0070은 지우기가 막힐 때 사이트의 이름을 보이라고만 했다.
- 비밀 값이 "확인하지 못함"일 때도 "바꾸기"는 누를 수 있다. 저장은 위젯 테스트 페이지의 서버가 답해야 된다.
- 이름과 로그인이 풀리는 칸을 함께 고치면 창 하나에 까닭을 모아 보인다. 창을 두 번 띄우지 않는다.
- "나머지 설정"은 기본값과 다른 값이 있어도 접힌 채로 열리고, 그 칸에 저장 오류가 있으면 펼쳐진 채로 선다.
- 유지 시간은 분으로 적고 옆에 시간으로 풀어 보인다.

## 그린 뒤

1. 13개 화면을 그대로 확정할지 선택 화면 하나로 묻고, 답을 캔버스 메모에 적는다.
2. `/ui-design` 7단계대로 `.dc.html`과 `canvas.json`을 이 폴더에 옮기고 `README.md` 표를 채운다. 기준 커밋은 근거 문서를 읽은 `69dcfced`, 동기화한 커밋은 디자인 시스템 색인 `lastChange`의 `agent-os main@12de4269`다.
3. 명세(`/to-spec`)는 화면의 제안과 "탐색용 가정"을 하나씩 정한다.

아티팩트: https://claude.ai/artifact/XGQoeudeHbNDPChVRacRNc
