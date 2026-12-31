# cloud-session-sets-origin-head: 클라우드 세션이 시작될 때 `origin/HEAD`를 세운다

**What to build:** 클라우드 세션의 클론에는 `origin/HEAD`(원격의 기본 브랜치가 어느 것인지 이 클론에 적어 둔 표시)가 없다. PR 직전 보안 리뷰(내장 `/security-review`)는 `git diff origin/HEAD...`로 변경을 모으므로 그 표시가 없으면 실패하고, 세션마다 `git remote set-head origin dev`를 손으로 쳐 왔다. 클라우드 세션이 시작될 때 세션 시작 훅(`tools/hook_session_web_deps.py`)이 표시가 없으면 `dev`로 세운다. 그 클론이 `dev`를 받은 적이 없으면 `dev`부터 받는다. 표시가 이미 있으면 건드리지 않는다. 로컬 세션에서는 아무것도 하지 않는다.

**대기열:** cloud-session-clone-has-no-origin-head, cloud-clone-has-no-origin-head

**Status:** in-progress

## 수용 기준

- [ ] `origin/HEAD`가 없는 클론에서 훅이 `origin/HEAD`를 `origin/dev`로 세운다. `origin/dev`를 받은 적이 없는 클론에서는 `dev`를 받은 뒤 세운다
- [ ] 커밋을 가리키는 `origin/HEAD`가 이미 있거나 원격 `origin`이 없는 클론은 그대로 두고 아무것도 알리지 않는다
- [ ] `dev`를 받지 못하면 `origin/HEAD`를 `main`으로 대신 세우지 않고, 까닭과 손으로 칠 명령을 세션에 알린다
- [ ] 위 셋을 진짜 git의 임시 저장소로 확인하는 시험이 있고, 고치기 전에 빨갰다
- [ ] 이 클라우드 컨테이너에서 훅을 등록 모양 그대로 불러 `origin/HEAD`가 세워지는 것을 봤다
- [ ] `docs/constitution/operations.md`에 있던, 클라우드 세션의 클론은 `origin/HEAD`가 dev일 것이라는 어림을 본 사실로 고치고 헌법 판을 올렸다
- [ ] `.claude/rules/tools.md`의 세션 시작 훅 설명에 이 준비가 있다
- [ ] 대기열 항목 둘을 닫았다
- [ ] 검증 명령이 모두 초록이다
