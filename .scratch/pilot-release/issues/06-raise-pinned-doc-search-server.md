# 06: 통합 배포가 담는 문서 검색 서버를 새 출시 후보로 올린다

**What to build:** 통합 배포(Agent OS와 문서 검색 서버를 함께 올리는 배포)의 묶음을 받은 운영자가, 검색을 맡는 데이터베이스를 바꾼 뒤의 문서 검색 서버를 받는다. 제품 0.1이 이 판을 담고, 두 평가 보고서도 이 판으로 잰다.

**할 일이 없을 수 있다.** deploy-package의 티켓이 먼저 이 판으로 올렸으면(`deploy/reference/rag-engine.lock`이 이미 그런 판이다) 까닭 한 줄을 이 파일에 적고 상태를 `wontfix`로 바꾼 PR 하나를 합쳐 닫는다. 브랜치는 `docs/close-raise-pinned-doc-search-server`다. 티켓만 고치는 PR이라 커밋 검사의 면제 모양에 든다. 닫지 않으면 08이 이 티켓을 기다린 채로 남는다.

근거는 명세 `.scratch/pilot-release/spec.md`의 "티켓의 차례와 기다리는 것"의 끝, ADR 0073 결정 "함께 담는 문서 검색 서버의 판", `.scratch/deploy-package/spec.md`의 "고정한 판과 묶음 짓기"다.

**Blocked by:** 기능 deploy-package가 끝난 것(판을 적는 잠금 파일과 묶음을 짓는 도구와 통합 배포 시험을 그 기능이 만든다), `rag-engine:qdrant-search`가 끝난 뒤에 나온 문서 검색 서버의 출시 후보

**Status:** ready-for-agent

### 어느 판인가

- [ ] answer-eval의 티켓 25가 보고서를 냈으면 그 보고서가 쓴 판이다. 번호는 `.scratch/answer-eval/reports/README.md`에 있다. 아직 내지 않았으면 기능 `qdrant-search`가 끝난 뒤의 출시 후보 가운데 가장 새 것이고, 고른 번호를 티켓 25에 적어 같은 판을 쓰게 한다
- [ ] 그 판의 묶음에 `LICENSE`가 들었는지 본다. 들지 않았으면 사용자에게 알린다. 문서 검색 서버 저장소에 넣으라는 지시문은 명세 Further Notes에 있다. 이 티켓을 막지는 않는다

### 올리기

- [ ] `deploy/reference/rag-engine.lock`의 판 번호와 해시와 주소를 바꾼다. 해시는 그 주소에서 직접 받아 잰 값이다
- [ ] 판을 올리는 변경이 함께 할 다섯 가지를 한다. `deploy/reference/`의 파일을 Read로 열 때 실리는 규칙 파일이 그것을 든다
- [ ] 그 판이 읽는 문서 형식, 파일의 크기와 쪽수의 한도, 아직 고치지 않은 문제를 읽어 이 파일의 Comments에 적는다. 09가 지원 범위 문서에 옮긴다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다. 잠금 파일을 고치므로 통합 배포 시험을 로컬에서 친다

합친 뒤 이 변경이 든 Agent OS의 출시 후보가 있어야 08이 잴 수 있다. 08의 `**Blocked by:**`가 그것을 든다. 끝나는 기능이 없어 후보가 나오지 않으면 08을 맡은 세션이 사용자에게 묻고 dev를 main에 한 번 올린다(같은 ADR 결정).
