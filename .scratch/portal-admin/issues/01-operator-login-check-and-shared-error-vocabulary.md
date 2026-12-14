# 01: 위젯 관리 서버가 운영자 로그인을 확인한다 — 공유 어휘와 로그인 경로 둘

**What to build:** 위젯 관리 서버(위젯 설정을 데이터베이스에 들고 위젯에 내주는 파이썬 서버, `widget-admin/`)가 운영자의 브라우저가 보낸 로그인 쿠키를 받아 Agent OS 서버에 "지금 누구인지"를 묻고, 로그인한 운영자 계정의 이름을 답한다. 쿠키가 없거나 Agent OS가 거절하면 401 `unauthorized`를, Agent OS가 2초 안에 답하지 않거나 서버 오류를 답하면 503 `service_unavailable`을 낸다. "갱신" 경로는 받은 쿠키를 Agent OS의 갱신 경로에 전하고, Agent OS가 낸 `Set-Cookie` 줄들을 글자 그대로 되돌린다. 두 경로는 다른 사이트의 페이지가 운영자의 브라우저를 빌려 보낸 요청을 403 `forbidden`으로 거절한다(요청 출처 검사). 화면은 아직 없고, 시험과 `curl`로 확인한다.

이 기능의 첫 티켓이고 나머지 전부를 막는다. 계약 파일 `widget-admin/openapi.json`(서버와 화면이 함께 기대는 경로와 응답 모양의 목록)에 여러 경로가 함께 쓰는 어휘 셋(오류 코드, 거절 한 줄의 모양, 요청 출처 검사)과 로그인 확인의 두 경로를 더한다. 나머지 운영자용 경로 다섯과 안쪽 길은 그것을 짓는 티켓이 하나씩 더한다. 짓기 전의 경로를 계약에 먼저 적으면 그사이 계약과 서버의 답이 어긋나기 때문이다(admin-login의 티켓 01이 같은 길을 갔다). 리뷰의 질문은 "동작하나"가 아니라 이 이름과 모양으로 오래 살 수 있느냐다.

근거는 명세 `.scratch/portal-admin/spec.md`의 "프로그램 사이의 길", "저장 경로"의 거절의 꼴과 답의 갈래, "저장할 때의 검사"의 까닭 표, "로그인 확인", "포트와 compose"의 시작 값 표, Testing Decisions의 위젯 관리 서버 사례다. 결정은 ADR 0064 결정 "로그인"과 그 이력, ADR 0062 결정 "요청 출처 검사"다. 이 티켓의 "명세 검토"는 일지 `docs/journal/2026-12-14-1859-portal-admin-tickets.md`의 "명세 검토" 절을 가리킨다.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

### 계약의 공유 어휘

- [ ] 오류 코드의 어휘를 셋에서 일곱으로 늘린다. 401 `unauthorized`, 403 `forbidden`, 409 `conflict`, 503 `service_unavailable`을 더하고, 같은 상태 코드에는 Agent OS와 같은 글자를 쓴다. 표 밖의 상태 코드를 계열로 접는 규칙은 그대로다(명세 "저장 경로"의 답의 갈래)
- [ ] 거절 한 줄(`violations`의 한 줄)에 칸 둘을 더한다. 늘 있는 `reason`(까닭의 이름)과, 발급자가 겹쳤을 때만 값이 있고 그 밖에는 `null`인 `site`다. `reason`은 고르는 값 여덟(`required`, `bad_format`, `too_long`, `malformed`, `not_url`, `url_userinfo`, `name_taken`, `issuer_taken`)의 목록으로 계약에 박는다. `message`는 사람이 읽는 영어 한 줄로 둔다(명세 "저장 경로"의 거절의 꼴, "저장할 때의 검사"의 표)
- [ ] 프레임워크가 요청의 형을 보다 낸 어긋남(지금의 422)도 새 모양으로 낸다. 형의 어긋남만 모아 `reason` `malformed`, `site` `null`로 낸다. `field`는 `body.login_url`처럼 점으로 이은 경로다
- [ ] 운영자용 경로의 401은 `WWW-Authenticate` 머리를 싣지 않는다
- [ ] `widget-admin/openapi.json`은 `PYTHONUTF8=1 uv run python tools/export_widget_admin_openapi.py`로 뽑고, 생성 클라이언트 패키지 `@agent-os/widget-admin-client`의 생성 타입을 같은 커밋에 싣는다. 운영자용 경로를 부르는 클라이언트는 그것을 처음 쓰는 03이 더한다

### 로그인 확인의 두 경로

- [ ] `/operator/` 아래에 "지금 누구인지"와 "갱신" 경로를 둔다. 경로의 끝 이름은 이 티켓이 정하고 계약에 싣는다. "지금 누구인지"는 들어왔으면 계정 이름을 답한다(Agent OS의 `/auth/me`가 답한 `name`)
- [ ] 요청마다 받은 로그인 쿠키를 Agent OS의 `/auth/me`에 전해 확인하고, 그 답을 기억하지 않는다. Agent OS가 로그인 시간이 끝났다고 답해도 서버가 스스로 갱신을 부르지 않고 401을 낸다(명세 "로그인 확인"의 "갱신을 일으키는 쪽은 화면이다")
- [ ] Agent OS에 보내는 요청에는 로그인 쿠키 둘(`__Host-aos_at`, `__Host-aos_rt`)만 담은 `Cookie` 머리를 싣는다. `Sec-Fetch-Site`, `Origin`, `Referer`, `X-Forwarded-For`와 로그인 쿠키가 아닌 쿠키는 싣지 않는다
- [ ] "갱신"의 응답에는 Agent OS가 낸 `Set-Cookie`를 줄마다 옮긴다. 줄의 수와 차례와 글자를 바꾸지 않고 여러 줄을 한 값으로 합치지 않는다. Agent OS가 갱신을 거절하며 쿠키를 지우는 줄을 내면 그것도 같은 방식으로 옮긴다. 상태 코드는 Agent OS가 받아 주면 그 성공(지금 204)을, 거절하면 401을, 답하지 않으면 503을 낸다
- [ ] Agent OS를 부르는 클라이언트는 `httpx2`이고 응답의 `Set-Cookie`를 기억하지 않게 짓는다. 검토 때의 판(2.13.0)에는 쿠키 저장을 끄는 인자가 없어, 프로브는 받는 도메인이 하나도 없는 정책의 통(`http.cookiejar`)을 주었다(명세 "로그인 확인"의 "부르는 클라이언트"). 어느 방법으로 짓든 아래 시험이 지킨다
- [ ] 두 호출에 제한 시간 2초를 건다. 제한 시간은 서버를 지을 때 받는 값으로 두어 시험이 짧은 값으로 돈다
- [ ] Agent OS 서버의 주소를 시작 값으로 받는다. 없으면 뜨지 않고, 멈출 때의 글은 지금의 시작 점검 글과 같은 꼴로 그 값의 이름을 말한다. 단독 compose(`deploy/standalone/compose.yaml`)의 위젯 관리 서버 서비스와, 위젯 관리 서버를 띄우는 e2e 준비(`web/packages/e2e-stack`, 단독 배포 e2e)에 그 값을 준다

### 요청 출처 검사

- [ ] `/operator/` 아래의 모든 경로에 Agent OS와 같은 규칙을 건다. `Sec-Fetch-Site`가 있으면 `same-origin`만 받고, 없으면 `Origin`도 없을 때만 받는다. `Sec-Fetch-Mode`와 그 밖의 머리는 보지 않는다. 거절은 403 `forbidden`이고 어느 머리가 무슨 값이었는지 싣지 않는다
- [ ] 미들웨어나 의존성의 차례에서 요청 출처 검사와 로그인 확인이 서는 자리를 정하고 `.claude/rules/widget-admin.md`에 적는다. `/widget-settings`와 `/health`에는 걸리지 않는다

### 묶음과 문서

- [ ] `widget-admin/pyproject.toml`의 의존성에 `httpx2`를 더한다. 잠금 파일에 새 패키지가 들지 않는지 보고, 위젯 관리 서버의 이미지(`deploy/images/widget-admin.Dockerfile`)를 지어 본다
- [ ] `docs/constitution/tech.md`의 런타임 의존성 행에 위젯 관리 서버가 Agent OS의 두 경로를 `httpx2`로 부른다는 것을 적는다. 이 사정은 ADR 0064의 이력(2026-12-14)에 이미 있다
- [ ] `.claude/rules/widget-admin.md`를 고친다. 오류 코드의 어휘(셋에서 일곱), 거절 한 줄이 Agent OS의 사본에서 칸 둘을 더해 갈라졌다는 것, 위의 차례다. 규칙 파일을 고치기 전에 Skill 도구로 `writing-for-agents`를 부른다

### 시험

- [ ] 요청 출처: `Sec-Fetch-Site`가 `cross-site`, `same-site`, `none`인 요청과 그 머리 없이 `Origin`만 있는 요청이 403이다. `same-origin`인 요청, 두 머리가 다 없는 요청, `Sec-Fetch-Mode: cors`만 있는 요청은 지난다
- [ ] 로그인 쿠키가 없거나 Agent OS 대역이 거절한 요청은 401이고 `WWW-Authenticate`가 없다. Agent OS 대역이 답하지 않거나 서버 오류를 답하면 503이고 401과 다르다(시험은 제한 시간을 짧게 준다)
- [ ] 위젯 관리 서버가 Agent OS 대역에 보낸 요청이 두 경로뿐이다. 계약의 모든 운영자용 오퍼레이션을 훑어 한 번씩 부른 뒤 대역이 적어 둔 목록으로 본다. 계약에서 훑으므로 뒤 티켓이 더하는 경로도 같은 시험에 든다
- [ ] "갱신"의 답이 Agent OS 대역이 낸 `Set-Cookie` 줄들과 글자 그대로 같고 줄의 수도 같다. 대역이 갱신을 거절하며 쿠키를 지우는 줄을 냈을 때도 같다
- [ ] Agent OS 대역이 로그인 시간이 끝났다고 답한 요청 뒤에, 대역이 받은 요청에 "갱신"이 없다
- [ ] 브라우저의 머리(`Sec-Fetch-Site`, `Origin`, `Referer`)와 로그인 쿠키가 아닌 쿠키를 함께 실어 보낸 요청에서, 대역이 받은 요청에는 그 머리들이 없고 `Cookie`에는 로그인 쿠키 둘뿐이다
- [ ] "갱신"을 한 번 지난 뒤 쿠키 없이 보낸 요청에서, 대역이 받은 요청에 쿠키가 없다. 대역은 `http` 주소로 서므로 갱신의 답에 `Secure`가 없는 표식 쿠키 한 줄을 더 싣는다. `Secure`인 쿠키만으로는 기억하는 클라이언트도 이 시험을 지나기 때문이다
- [ ] 알아볼 수 있는 표식을 넣은 쿠키로 모든 운영자용 경로를 부른 뒤, 서버의 로그 출력과 데이터베이스의 모든 표에 그 표식이 없다. 이 시험도 계약에서 경로를 훑는다
- [ ] 계약 파일의 최신성 시험(`tests/widget_admin/test_contract.py`)이 새 어휘와 두 경로를 본다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [ ] 이름 바꾸기 chore(대기열 항목 `widget-test-page-term-leftovers-before-portal-admin`)가 아직이면 자기가 고치는 파일에서만 새 이름 "위젯 테스트 페이지"를 쓴다(명세 Out of Scope "이름 바꾸기")
- [ ] compose와 e2e 준비에 시작 값을 더했으므로 이 PC에서 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`), 위젯 e2e, 위젯 테스트 페이지 e2e를 돌리고 결과를 일지에 적는다
