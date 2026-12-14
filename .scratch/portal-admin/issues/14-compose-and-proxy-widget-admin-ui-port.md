# 14: 단독 compose와 프록시에 위젯 관리 화면을 더한다

**What to build:** 배포하는 운영자가 단독 compose를 띄우면 위젯 관리 화면도 함께 뜨고, 관리 화면과 같은 이름의 포트 8444(기본)에서 열린다. 운영자는 관리 화면용 포트(8443)와 같은 방식으로 그 번호를 바꾸거나 인터넷에서 닫을 수 있다. 닫으면 서버 자신의 `127.0.0.1`에서만 열린다. 이 포트로 온 요청은 모두 위젯 관리 화면의 컨테이너로 가고, 방문자용 포트에서는 위젯 관리 서버의 운영자용 경로와 안쪽 길이 닿지 않는다.

위젯 관리 화면은 관리 화면과 같은 이름(호스트)으로 열어야 한다. 로그인 쿠키는 그 이름에만 실리기 때문이다. `https://admin.example.com:8443`에서 로그인하고 `https://widget.example.com:8444`를 열면 "로그인이 필요하다"만 보인다. 배포 안내가 이 조건을 적는다.

근거는 명세 `.scratch/portal-admin/spec.md`의 "포트와 compose", "판을 올릴 때"의 운영자가 할 일 3, "티켓이 코드와 같은 티켓에서 고치는 문서"의 사례 표와 배포 안내 항목, Testing Decisions의 프록시와 compose 문단이다. 결정은 ADR 0064 결정 "배포에 느는 것", ADR 0062 결정 "포트와 TLS", ADR 0056 결정 "루프백 규칙의 예외"다.

**Blocked by:** 03 (앱과 중계)

**Status:** ready-for-agent

### 이미지와 컨테이너

- [ ] 위젯 관리 화면의 이미지를 짓는 파일을 `deploy/images/`에 더한다. 그 앱이 쓰는 워크스페이스 패키지를 복사한다(이 티켓 때 있는 것 가운데 `@agent-os/widget-ui`, `@agent-os/portal-policy`도 쓰면 든다). 판마다 `tools/release.py`가 짓고 판 번호는 Agent OS와 같다
- [ ] 단독 compose(`deploy/standalone/compose.yaml`)에 위젯 관리 화면의 컨테이너 하나를 더한다. 호스트에 포트를 발행하지 않는다. 다른 프로세스와 같이 루프백에만 묶이고, 이미지 안에서만 켜지는 명시적인 설정이 있을 때에만 컨테이너 네트워크의 주소에 묶인다
- [ ] 그 판정이 다른 자리들과 같은지를 사례 표(`tests/fixtures/container_network/cases.json`)로 잠근다. 그 표를 든 문서인 루트 `README.md`의 두 자리(구조의 `fixtures/container_network/` 줄과 프로세스의 판정을 사례 표 하나가 잠근다는 문장)와 그 폴더의 `README.md`를 고친다. 루트 `README.md`가 세는 프로세스는 다섯에서 여섯이 된다
- [ ] 컨테이너에 상태 확인을 둔다. 방식은 release-image가 관리 화면의 컨테이너에 둔 것과 같다
- [ ] compose가 위젯 관리 화면에 시작 값을 준다. 위젯 관리 서버의 주소, 관리 화면의 주소와 위젯 테스트 페이지의 주소다(뒤의 둘은 없으면 화면이 같은 이름으로 짓는다)

### 프록시의 포트

- [ ] 프록시(`deploy/standalone/proxy/site.conf`)에 위젯 관리 화면용 TLS 포트 하나를 더한다. 컨테이너 안에서 듣는 번호는 지금의 8443(방문자용), 8080, 9443(관리 화면용)과 겹치지 않게 고른다. 방문자용, 관리 화면용과 같은 인증서를 쓴다. 이 포트로 온 요청은 경로를 가리지 않고 위젯 관리 화면의 컨테이너로 넘긴다
- [ ] compose가 그 포트를 호스트에 발행한다. 여닫는 설정의 이름은 `AGENT_OS_WIDGET_ADMIN_ADDRESS`와 `AGENT_OS_WIDGET_ADMIN_PORT`이고 번호의 기본은 8444다. 운영자의 `.env`에 드는 이름이라 판에 나간 뒤에 바꾸면 느낌표가 붙는 변경이 된다

### 시험

- [ ] 단독 배포 e2e(`web/packages/e2e-standalone`)의 호스트에 연 포트 목록에 8444를 더한다. 위젯 관리 화면용 포트가 위젯 관리 화면으로 가는 것, 방문자용 포트에서 위젯 관리 서버의 `/operator/`와 `/internal/`이 닿지 않는 것을 더한다. 위젯 테스트 페이지의 안쪽 길이 닿지 않는 사례는 그 길을 짓는 16이 더한다
- [ ] Docker와 비어 있는 호스트 포트(80, 443, 3000, 8443, 8444)가 있어야 돈다. 이 PC에서 돌리고 결과를 일지에 적는다. CI의 그 잡은 main으로 가는 PR과 main 푸시에서만 실제로 시험한다

### 문서와 노트

- [ ] 배포 안내(`deploy/standalone/README.md`)에 위젯 관리 화면용 포트와 여닫는 법, 관리 화면과 같은 이름으로 열어야 한다는 조건을 적는다. 설정 이름의 예시 파일이 있으면 두 이름을 더한다
- [ ] `docs/release-notes/upgrade/`의 원고에 위젯 관리 화면용 포트(기본 8444)를 방화벽에서 여는 법을 적는다(선례는 `docs/release-notes/upgrade/admin-port.md`). 배포를 바꾸므로 `docs/constitution/operations.md`의 느낌표 기준에 대 보고 제목에 붙인다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [ ] 이름 바꾸기 chore(대기열 항목 `widget-test-page-term-leftovers-before-portal-admin`)가 아직이면 자기가 고치는 파일에서만 새 이름 "위젯 테스트 페이지"를 쓴다(명세 Out of Scope "이름 바꾸기")
- [ ] 단독 배포 e2e를 이 PC에서 친다(위 시험 항목)
