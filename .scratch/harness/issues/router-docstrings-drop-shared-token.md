# router-docstrings-drop-shared-token: 운영자 채널의 설명 글 둘이 없어진 공유 토큰을 말하지 않는다

**What to build:** 운영자가 실행을 시작하고 이어 가고 승인하는 경로(`/runs`)의 코드 `src/agent_os/channel/http/router.py`에서 함수 설명 글(독스트링) 둘이, 공유 토큰으로 온 요청에는 계정이 없다고 적는다. 공유 토큰은 여러 사람이 함께 쓰던 비밀 값(관리 토큰과 채널 토큰)이고 ADR 0062의 결정으로 없앴다. 지금 그 경로는 로그인 쿠키로만 열리고 `Authorization` 머리만 싣고 온 요청은 401이다. 두 글을 믿으면 토큰으로도 실행을 시작할 수 있다고 잘못 안다. 두 글이 지금의 자격(로그인 쿠키)만 말하게 고친다. 글만 고치고 동작은 바꾸지 않는다. ADR과 일지는 기록이라 고치지 않는다. 공유 토큰을 없앤 앞 티켓 `.scratch/admin-login/issues/13-remove-shared-tokens.md`의 남은 일이고, 티켓을 harness 폴더에 두는 것은 사용자의 요청이 정했다.

**대기열:** 없음

**Status:** in-progress

## 수용 기준

- [ ] `_account_of`의 독스트링이 계정 이름을 로그인 쿠키의 짧은 JWT에서 읽는다고만 적고, 이름이 없는 갈래의 뜻을 `src/agent_os/http/auth.py`의 `operator_of`와 같게 적는다(그 경로에서 없음은 조립의 결함이다)
- [ ] `_operator_router` 안의 `started`의 독스트링이 공유 토큰으로 온 요청을 말하지 않는다
- [ ] `src/`, `tests/`, `.claude/rules/`에서 `공유 토큰`을 줄이 바뀐 자리까지 찾아 읽었고, 공유 토큰이 지금도 통한다고 읽히는 글이 없다
- [ ] 동작이 바뀌는 줄이 없다. 독스트링을 뺀 파이썬 구문 나무(AST)가 고치기 전과 같고 `openapi.json`이 그대로다
- [ ] 시험과 타입 검사와 린트가 모두 지난다
