# 02: 저장소와 단독 배포의 묶음에 라이선스 파일이 있다

**What to build:** 이 제품을 써 보려는 사람이 저장소 맨 위와 단독 배포의 묶음(Agent OS만 서버에 올리는 데 필요한 파일들)에서 `LICENSE`를 열어, 허락 없이는 쓸 수 없다는 것과 막지 않는 것 둘을 쉬운 말로 읽는다. 다른 저장소에서 옮겨 온 스킬의 사본 옆에는 원본의 라이선스 글이 있다.

통합 배포(Agent OS와 문서 검색 서버를 함께 올리는 배포)의 묶음에 넣는 일은 09가 한다. 그 묶음의 폴더가 아직 없다. 이미지에 넣는 일은 03이 한다.

근거는 명세 `.scratch/pilot-release/spec.md`의 "라이선스 파일", Testing Decisions "라이선스 파일"이다.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

### 라이선스 파일

- [ ] 저장소 맨 위에 `LICENSE`를 둔다. 글은 명세 "라이선스 파일"의 코드 블록과 글자 그대로 같다. 사용자가 승인한 글이라 고치지 않는다. 고칠 것이 보이면 사용자에게 묻는다
- [ ] 같은 파일의 사본을 `deploy/standalone/LICENSE`에 둔다. 두 파일은 한 바이트도 다르지 않다
- [ ] 루트 `README.md`에 이 파일을 가리키는 한 줄을 더한다
- [ ] 단독 배포 안내(`deploy/standalone/README.md`) 2절의 파일 목록에 `LICENSE`의 줄을 더한다. 이미지에 든 남의 라이선스 글의 자리는 03이 이 줄에 이어 적는다

### 스킬 사본의 원본 라이선스

- [ ] `.claude/skills/` 아래에 원본 저장소(`mattpocock/skills`)의 라이선스 글을 담은 파일 하나를 둔다. 저작권 줄과 허락 글이 원본과 글자 그대로 같고, 어느 커밋에서 받았는지 적는다
- [ ] 그 저장소에서 온 스킬의 이름을 같은 파일에 적는다. 원천은 루트 `skills-lock.json`이다(스킬 열둘). 거기에 없는 `grill-me`는 그 저장소의 목록과 대 본다. 스킬 머리의 "프로젝트 사본" 주석으로 가르지 않는다
- [ ] 그 파일이 스킬로 읽히지 않는 것을 새 세션의 스킬 목록에서 본다. 지침 검사(`tools/check_instructions.py`)도 지난다

### 시험

- [ ] 저장소 상태 시험이 두 파일이 있고 한 바이트도 다르지 않은지 본다. 하나를 고친 사본에서 빨개지는 것을 본다. 셋째 사본(`deploy/reference/LICENSE`)은 09가 이 시험에 더한다
- [ ] 묶음을 짓는 도구의 시험(`tests/tools/test_release.py`와 그 옆)이 단독 배포의 묶음에 `LICENSE`가 드는지 본다
- [ ] 안내를 지키는 시험(`tests/tools/test_deploy_guide.py`)이 그대로 지난다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다. `deploy/standalone/`을 고치므로 단독 배포 e2e와 그 실제 모델 시험(`docs/constitution/operations.md` LLM 테스트)을 로컬에서 친다. dev로 가는 PR의 CI는 그 시험을 돌리지 않는다
