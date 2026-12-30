## 변경사항

<!-- 무엇을 바꿨는지는 diff가 보여준다. 리뷰어(사람과 봇)가 필요한 것은 "왜"와 "남긴 위험"이다 -->

### 변경 유형

- [ ] `feat` 새 기능
- [ ] `fix` 버그 수정
- [ ] `refactor` 리팩토링 (기능 변경 없음)
- [ ] `test` 테스트만
- [ ] `docs` 문서·지침
- [ ] `chore` 빌드·의존성·설정·하네스
- [ ] `perf` 성능
- [ ] `style` 포맷만

### 왜 이렇게 했나

<!-- 대안이 있었다면 왜 택하지 않았는지. 여러 티켓에 걸쳐 구속력을 갖는 결정이면 docs/adr/ 링크 -->

### 남긴 위험

<!-- 이 PR이 하지 않은 것, 다음 티켓으로 미룬 것, 확신이 없는 판단. 없으면 "없음" -->

### 계약 영향

<!-- 계약(CLAUDE.md 작업 규약 2)에 닿지 않았으면 "없음".
     닿았으면 어느 계약의 무엇이 바뀌었는지, 그 때문에 함께 바꾼 것(ADR, `schema_version`, 다시 뽑은 `openapi.json`과 생성 클라이언트, 헌법 판), 이 변경을 기다리는 티켓을 적는다 -->

### 올릴 때 운영자가 손댈 것

<!-- 이 변경을 올리는 운영자가 자기가 쥔 것(설정, 환경 변수, 데이터, 플러그인 코드)을 고쳐야 하거나, 손대지 않으면 올린 뒤 동작이 멈추면 무엇을 무엇으로 바꾸는지 적는다. 없으면 "없음".
     있으면 PR 제목 접두에 느낌표를 붙이고(`feat!: …`) `docs/release-notes/upgrade/<이름>.md`를 새로 싣는다. 기준은 `docs/constitution/operations.md`의 "릴리스 노트 원고". 노트 검사(`tools/check_notes.py`)가 느낌표와 그 파일의 짝을 CI에서 본다 -->

## 변경된 영역

<!-- 실제로 바뀐 경로만 체크한다. 괄호는 그 영역을 바꿀 때 같이 확인할 것 -->

- [ ] `src/agent_os/sdk/` — 계약 (디스크 형식이 바뀌면 `schema_version`과 ADR, 플러그인이 보는 표면이 바뀌면 ADR)
- [ ] `openapi.json`, `src/agent_os/server.py`, `src/agent_os/http/` — 계약(`openapi.json`)과 그것을 만드는 HTTP 표면 (`openapi.json`의 diff가 의도한 변경뿐인가. 모델 독스트링과 `operation_id`가 계약에 실린다. 이 줄 밖의 `admin/`·`channel/http/` 라우트나 `sdk/`의 이벤트 모델을 바꿔도 `openapi.json`이 바뀐다. 규칙은 `.claude/rules/http.md`)
- [ ] `src/agent_os/core/` — 포트 다섯 밖의 새 포트가 없는가, 프로바이더 import가 없는가
- [ ] `src/agent_os/channel/`, `admin/` — 서로 import하지 않는가, 조립은 `main`·`server`인가
- [ ] `src/agent_os/adapters/` — 포트를 상속하지 않고 시그니처로 만족하는가
- [ ] `plugins/` — 매니페스트와 디렉터리의 `kind`가 맞는가
- [ ] `tests/` — `src/` 미러링, Fake는 픽스처에서 포트 타입으로 annotate
- [ ] `web/` — 판정자 설정(`web/eslint.config.mjs`)을 바꿨으면 `web/eslint.config.test.ts`에 위반 사례를 더했는가, 경로에 기대는 규칙을 경로와 무관하게 썼는가, 새 tsconfig는 기준 tsconfig를 extends하는가
- [ ] `.claude/`, `tools/`, `.pre-commit-config.yaml` — 하네스 (실제 실행으로 확인했는가, 새 검사는 `tools/mutate.py`로 변이를 넣어 빨강을 봤는가, 이 검사가 **못 보는 것**을 어디에 적었고 그 주장을 쟀는가, 훅은 `tools/hook_payloads.toml`에 발동 페이로드와 발동하지 말아야 할 **실제** 입력을 더했는가(`tools/run_hooks.py`가 pre-commit에서 돈다), 구조가 바뀌었으면 README 트리도 갱신했는가)
- [ ] `docs/`, `CLAUDE.md`, `CONTEXT.md`, `CODING_STANDARDS.md` — 지침·헌법·ADR (원천 하나, CLAUDE.md 200줄 이하)
- [ ] `.github/` — 워크플로 (`claude-code-review.yml`을 바꾸면 별도 PR로 먼저 병합. 그 PR은 claude-review가 건너뛰므로 CodeRabbit 코멘트와 셀프 리뷰를 손으로 본다. 그 PR에서 코멘트 0개 가드(`Fail when Claude left no comment` 스텝)는 코멘트를 세지 않는 대신, 그 파일과 그 스텝이 허용한 경로(일지·대기열 등. 원천은 그 스텝의 패턴) 밖의 파일이 함께 실리면 실패한다. 그래서 그 워크플로의 동작을 서술한 문서 가운데 허용 경로 밖의 것(이 템플릿, `operations.md` 등)은 그 PR이 병합된 뒤 따로 고친다. 다른 워크플로만 바꾼 PR은 리뷰가 돌고 가드가 코멘트를 센다. `operations.md` 리뷰 파이프라인)
  - 필수 검사 `verify`의 판정을 바꿨으면 draft 동안 빨강이어야 하는 경우와 다시 돌린 시도를 실제 실행해 봤는가(`operations.md` 가드레일)

## 체크리스트

<!-- 실제로 실행한 것만 체크한다. 커밋의 pre-commit이나 `uv run python tools/run_checks.py`가 돌린 검사도 실행이고(러너의 pytest는 프로세스를 나눠 돈다), 그 출력에서 Skipped인 검사는 실행이 아니다(CLAUDE.md 검증 명령 절). 문서만 바꾼 커밋이라 Deferred to CI로 찍힌 검사와 문서를 읽는 시험만 돈 pytest도 비워 두고 CI가 돈다고 적는다(dev로 가는 문서만의 PR이면 병합 뒤 dev의 CI). 안 돌렸으면 비워 두고 이유를 한 줄 적는다 -->

- [ ] `uv run ruff check . && uv run ruff format --check .`
- [ ] `uv run pyright`
- [ ] `uv run lint-imports`
- [ ] `pnpm -C web verify`
- [ ] `uv run pytest -q` (LLM 테스트가 **지나는 코드** — `core/run.py`·`core/loop.py`, 어댑터, `channel/`, `main.py`, `evaluation/`, `worker/` — 를 건드렸다면 `uv run --env-file .env pytest -m llm`도, 위젯·api-client의 위젯 몫·서버의 최종 사용자 경로와 항목의 투영을 건드렸다면 `uv run --env-file .env pytest -m llm_widget`도, 위젯 테스트 페이지·서버의 최종 사용자 경로를 건드렸다면 `uv run --env-file .env pytest -m llm_portal`도, 병합 조건의 범위(`docs/constitution/operations.md` LLM 테스트의 `llm_local`)를 건드렸다면 로컬 모델 시험 `uv run python tools/llm_local.py run`도(`--yes` 없이 쳐 예상 비용을 확인받은 뒤 `--yes`를 붙여 다시 친다. 워크트리에서의 `.env` 경로는 `docs/constitution/operations.md` LLM 테스트). 돌렸으면 일지 검사 절에 통과 수와 토큰 합계(실행 끝의 `LLM 토큰 합계` 줄))
- [ ] 커밋 전 `/code-review`로 셀프 리뷰하고 Critical·Major를 반영했다. 보류한 지적은 별도 티켓이나 회고 후보로 뺐고, 다른 층·티켓에 넘긴 것은 받는 쪽에 적었다
- [ ] PR 직전 `coderabbit-review` 서브에이전트를 돌렸다(보안·버그·성능 축). **`coderabbit auth status`의 `Seat:` 줄은 보고에 옮기는 값이고, CLI 축인지는 리뷰가 실제로 findings를 내는지로 가른다 — `Seat: not assigned`에서도 리뷰가 돌았다.** CLI가 돌지 못하면(미설치, 로그인 없음, 좌석 거절, 한도 초과) 내장 `/security-review`(보안, 작업을 커밋하고 origin/<기준 브랜치>를 합친 뒤에)와 `bug-perf-review` 서브에이전트(버그·성능)를 대신 돌리고, 무엇이 돌았는지와 결과를 적는다. **문서만 바뀐 PR도 면제가 아니다** — 설계 문서의 침묵이 곧 구현의 침묵이다(코드 0줄인 PR 넷에서 CWE 넷). 한도와 좌석 요건은 operations.md 리뷰 파이프라인
- [ ] 결정을 바꿨다면 그것을 참조하는 스킬·훅·rules·명세도 같이 고쳤다
- [ ] 새 환경 변수는 `.env.example`에 있다

## 확인 방법

```bash
uv run ruff check . && uv run ruff format --check .
uv run python tools/run_checks.py
```

<!-- 위 외에 확인한 시나리오, 재현 절차, 실행한 명령과 결과 -->

## 관련 티켓

<!-- 이 브랜치가 가리키는 티켓 경로. 기능 디렉터리의 티켓은 .scratch/<slug>/issues/NN-<slug>.md(명세는 .scratch/<slug>/spec.md),
     harness 티켓은 .scratch/harness/issues/<slug>.md. 티켓을 쓰지 않는 면제 PR이면 면제의 종류(기능의 설계·명세·티켓, 기록만)를 적는다.
     규약은 docs/agents/issue-tracker.md -->

## 리뷰어 참고

<!-- 특히 봐줬으면 하는 부분, 불확실했던 판단. 기준은 CODING_STANDARDS.md의 심각도와 리뷰 관점 넷.
     누가 어느 축을 보는지는 operations.md 리뷰 파이프라인. PR 직전 리뷰(CLI 또는 대체 둘) 결과는 위 체크리스트에.
     코멘트 0개인 초록은 리뷰 없음일 수 있다(operations.md) -->
