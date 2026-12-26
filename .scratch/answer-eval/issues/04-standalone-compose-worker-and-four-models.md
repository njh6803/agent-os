# 04: 배포 묶음에 worker와 견줄 모델 넷이 든다

**What to build:** 배포를 운영하는 사람이 배포 파일 묶음으로 제품을 띄우면 worker도 함께 뜬다. 배포 안내대로 서버를 멈추면 worker도 함께 멈춰, 복원과 옮기기와 되돌리기의 절차가 worker 때문에 막히지 않는다. 평가를 시작할 때 고를 모델 플러그인도 넷이 는다(`claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`, `claude-opus-5-5`). 기본 모델은 바뀌지 않는다.

이미 배포한 곳은 compose 파일을 새 묶음의 것으로 바꿔야 평가가 돈다. 바꾸지 않아도 나머지 기능은 전과 같다. "평가를 돌린다" 안내 절은 화면이 선 뒤 25가 쓴다.

근거는 명세 `.scratch/answer-eval/spec.md`의 "배포", "모델 플러그인 넷", "복원한 뒤의 평가", "리눅스에서 다시 볼 것", "티켓을 나눌 때 함께 둘 것"이다.

**Blocked by:** 02 (`agent-os worker` 명령과 복원의 잠금)

**Status:** ready-for-agent

### compose와 안내

- [ ] 단독 배포의 compose에 `worker` 서비스를 더한다. 이미지, 환경 변수, 볼륨, 뜨는 차례, 나머지 설정은 명세 "배포"의 첫 항목을 따른다. 플러그인 볼륨은 읽기 전용이고, 포트를 열지 않고, 상태 확인을 두지 않는다
- [ ] compose의 주석 "환경 변수 파일을 통째로 받는 것(…)은 serve 하나다."를 고친다
- [ ] 안내가 서버를 멈추라고 적는 곳마다 `docker compose stop serve worker widget-admin`이 된다. "판 올리기" 2번에는 지금 `compose.yaml`에 `worker`가 없으면 빼고 치라고 덧붙인다(명세 "배포"). 판 알림이 서버를 멈추라고 적는 문장에도 같은 조건을 붙인다(PR 766의 CodeRabbit 지적)
- [ ] 서비스 표에 worker의 줄을 더하고, 프록시를 `Up`만 보면 된다고 적은 두 곳에 worker를 함께 적는다. worker가 떠 있는지 보는 법과, 평가가 대화와 같은 모델 서버를 쓴다는 문단(명세의 글 그대로)을 더한다
- [ ] 안내와 묶음을 지키는 시험(`tests/tools/test_deploy_guide.py`, `test_release_ci.py`)이 새 서비스와 명령을 본다

### 모델 플러그인

- [ ] 넷을 지금의 `claude-opus-5`와 같은 모양으로 `plugins/models/`에 더한다. `docs/model-selection.md`는 고치지 않는다
- [ ] 안내의 모델 줄에 `claude-opus-5-6`은 제공사가 요청을 30일 동안 보관하는 조건이 있어야 쓸 수 있다고 적는다(예외와 출처는 명세)
- [ ] 이미 배포한 곳의 플러그인 볼륨에는 넷이 저절로 들어가지 않는다. 판 알림이 바뀐 예시 플러그인으로 싣는다(`docs/constitution/operations.md`)

### 시험

- [ ] 단독 배포 e2e에서 worker가 뜨고, 백업하고 복원하는 사례가 worker까지 멈춘 뒤 지난다. worker가 떠 있는 채로 복원하면 시작하지 않는다
- [ ] worker와 서버가 서로 만든 `evaluations/` 아래의 폴더를 읽는다(같은 사용자로 돈다). 13(평가 지우기)이 먼저 병합됐으면 worker가 만든 폴더를 서버가 지우는 사례도 이 티켓이 더한다

### 검증

- [ ] PR 제목에 느낌표를 붙이고 "올릴 때 할 일"의 원고를 싣는다. 이 판으로 올릴 때는 백업 앞의 멈추는 명령에서 `worker`를 뺀다고 적는다
- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다. 단독 배포 e2e를 친다
