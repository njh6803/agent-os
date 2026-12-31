# 일지: 통합 배포가 담을 문서 검색 서버의 판을 고정한다 (deploy-package 02)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 그 뒤 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/02-pin-doc-search-server-version.md
>
> 다음 작업: .scratch/deploy-package/issues/02-pin-doc-search-server-version.md. 통합 배포가 담을 문서 검색 서버의 판을 잠금 파일에 고정한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 2.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/02-pin-doc-search-server-version.md
> 브랜치: feature/02-pin-doc-search-server-version
> 모델: Sonnet 5.6 / high
> 읽을 것: 나란히 도는 티켓 .scratch/answer-eval/issues/16-evals-menu-and-home-screen.md, .scratch/answer-eval/issues/14-report-file-in-three-formats.md, .scratch/pilot-release/issues/03-images-carry-license-texts.md
> 이어받을 상태: 티켓의 Blocked by가 기다리던 판은 v0.1.0-rc.7로 나왔다. 여는 세션이 2026-12-30에 그 태그(fd8aa8f)를 읽기만 해서 본 것은 셋이다. src/rag_engine/main.py와 src/rag_engine/adapters/reader_token_command.py에 create-reader-token이라는 글자가 있고, deploy/standalone/README.md가 RAG_ENGINE_API_PORT와 RAG_ENGINE_API_BIND를 설명하며, .scratch/api-port-and-reader-token/plan.md에 끝 줄(2026-12-29)이 있다. 묶음 rag-engine-0.1.0-rc.7.tar.gz의 릴리스 주소는 로그인 없이 200으로 응답했다. 명령을 실제로 치거나 묶음의 해시를 재지는 않았다. rag-engine은 공개 저장소라 add_repo(access read)가 알려 주는 대로 받아 읽을 수 있고, 그 저장소는 고치지 않는다
> 확인할 선행 조건: 이 컨테이너의 도커로 문서 검색 서버의 이미지를 받아 띄울 수 있는지 확인하지 못했다. rc.7보다 새 판이 나왔는지 시작할 때 본다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- 선행 조건 둘을 봤다. `git ls-remote --tags`에서 가장 새 태그는 `v0.1.0-rc.7`이었다. 이 컨테이너의 도커(Engine 29.10.2, Compose 5.8.1)로 rc.7의 서버 이미지를 받아 띄웠다.
- 잠금 파일 `deploy/reference/rag-engine.lock`, 규칙 `.claude/rules/deploy-reference.md`와 그 카나리아 명세를 만들었다.
- rc.7의 묶음을 받아 명세와 대 봤다. 다른 것은 꼭 채우는 비밀 값 하나(`QDRANT_API_KEY`)와 digest로 고정한 이미지 하나(`qdrant`)다. 명세와 티켓 04·08·12에 반영했다. ADR 0072의 결정은 바뀌지 않았다.
- `create-reader-token`과 토큰을 실은 확인을 실제로 쳤다. 결과는 `.scratch/deploy-package/probes/README.md`의 "손으로 본 것"이다.
- `join_shape` 프로브를 rc.7의 구성 파일로 다시 돌렸다(열 회차 모두 기대대로).

## 셀프 리뷰

`code-review`를 커밋 전 작업 트리(기점 `9e51da4`, 수정 8개와 미추적 3개)에 두 서브에이전트로 돌렸다. Critical은 없었다.

표준 축(Major 2, Minor 5, Nit 3)에서 고친 것:

- (Major) 명세가 쳐 보지 않은 것까지 "적은 대로였다"고 적었다. 쳐 본 것과 읽은 것을 갈라 적었다.
- (Major) rc.7로 거짓이 된 옛 문장("지금의 판")을 그때의 판으로 고쳤다.
- 프로브 표의 `canary/` 줄, 기능 계획의 "02부터는 … 기다린다" 문장, 비밀 값 목록의 Qdrant 비밀 키(명세와 티켓 14), `worker` 검색의 명령, 규칙의 빈 갈래 둘(안내가 아직 없을 때, ADR 0072의 결정이 바뀌는 차이일 때), `rc.6`까지라고 적은 문장과 `env_file`의 `worker`를 고쳤다.

명세 축(Minor 5, Nit 2)에서 더 고친 것:

- "로그인 없이 받아진다"의 근거가 틀렸다. 이 세션의 프록시가 GitHub 인증을 넣는다(토큰 없이 친 `curl https://api.github.com/user`가 200이었다). 같은 주소를 WebFetch 도구로 불러 302와 서명된 파일 주소가 오는 것을 봤고, 프로브 `README.md`의 근거를 그것으로 바꿨다.
- 규칙의 이름표에 관리 명령 안의 이름표를 더했고, "그 안내"를 "문서 검색 서버 안내"로 적었다. 티켓 12 메모의 따옴표 인용을 실제 오류 글의 꼴로 고쳤다.

남긴 것: 없다.

## 검사

- 첫 커밋 `56c22e6`의 pre-commit이 모두 지났다(pytest, pyright, web-verify, lint-imports 등. 커밋 로그의 `Passed` 줄을 손으로 봤다). 헌법 판 검사만 대상 파일이 없어 `Skipped`였다.
- 인용 대조가 경고 둘을 냈다. 하나는 일지의 옛 따옴표라 이 파일에서 따옴표를 뗐고, 다른 하나(프로브 `README.md`의 "이미 있어 아무것도 바꾸지 않았습니다")는 문서 검색 서버의 명령이 낸 글을 그대로 옮긴 것이라 두었다.

## 인계

`커밋 뒤` 경계에서 세션 컨텍스트가 문턱을 넘어 넘긴다. 이 세션의 제목은 넘기기 전까지 `feature/02-pin-doc-search-server-version`이었다.

남은 단계:

1. 티켓 02의 "검증 명령이 모두 초록이다" 칸을 표시하고 `Status:`를 `done`으로 바꾼 뒤 `uv run python tools/plan_table.py`를 돌려 커밋한다. 이 기능에는 열린 티켓이 남으므로 끝 줄과 기능 단락은 없다.
2. PR을 연다(base는 `dev`). `deploy/`에 파일을 더해 제품 변경이고, 운영자가 올릴 때 손댈 것은 없어 제목에 느낌표를 붙이지 않는다.
3. CI와 봇 리뷰를 본다(`next-session` `merge.md` 2).
4. 병합은 사용자에게 먼저 묻는다.

사용자에게 물어 둔 질문은 없다. 확인에 쓴 임시 스크립트는 이 컨테이너의 스크래치패드에만 있고, 무엇을 쳤는지는 프로브 `README.md`의 "손으로 본 것"에 적었다.

이 세션을 연 세션의 ID는 `session_01HXNnb4JxVWNTa2QYcPeaBz`다. 일이 끝나거나 막히면 그 세션에 `send_message`로 결과를 한 번 짧게 알린다.

## PR 직전 리뷰 (이어받은 세션)

CodeRabbit CLI가 이 컨테이너에 없어(`command -v coderabbit`이 빈 출력) 대체 둘을 `origin/dev...HEAD`에 돌렸다.

- `/security-review`: High·Medium 지적 없음. 비밀 값, 토큰 값이 diff에 없고 잠금 파일을 읽는 코드가 아직 없다.
- `bug-perf-review`: 유효 1건(Minor), Critical·Major 없음. 잠금 파일 2행의 "로그인 없이 받은 파일"이 프로브 `README.md`의 근거(그 `curl`은 증거가 아니다)와 어긋났다. 고쳤다. 같은 근거를 쓰던 프로브 `README.md`의 rc.6 줄과 명세 "고정한 판과 묶음 짓기"의 괄호도 함께 고쳤다.
- 위 "검사" 절의 `헌법 판 검사만 대상 파일이 없어 Skipped였다`는 정확하지 않아 보인다. 이 브랜치에는 `.py` 변경이 없어(`git diff --name-only origin/dev...HEAD -- '*.py'`가 0줄) ruff 둘도 `Skipped`였을 것이다(어림. 티켓을 닫는 커밋에서는 `Skipped`를 손으로 봤다). 이어받은 세션이 `uv run ruff check .`와 `uv run ruff format --check .`를 쳐 둘 다 통과했다.

## 둘째 세션 (커밋 뒤를 이어받아 PR까지)

세션의 제목: `feature/02-pin-doc-search-server-version`.

### 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 그 뒤 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/02-pin-doc-search-server-version.md
>
> 다음 작업: .scratch/deploy-package/issues/02-pin-doc-search-server-version.md. 통합 배포가 담을 문서 검색 서버의 판을 잠금 파일에 고정한다
> 다음 단계: 구현
> 어디서: 새 세션. 같은 브랜치를 잇는다. 파일을 읽거나 고치기 전에 git fetch origin feature/02-pin-doc-search-server-version, git switch feature/02-pin-doc-search-server-version, git merge --ff-only origin/feature/02-pin-doc-search-server-version를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/02-pin-doc-search-server-version.md
> 브랜치: feature/02-pin-doc-search-server-version
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-2346-pin-doc-search-server-version.md의 "인계" 절
> 이어받을 상태: 인계: 커밋 뒤. 구현, 셀프 리뷰, 커밋, 푸시까지 했다. 남은 것은 티켓을 done으로 닫는 커밋, PR, CI와 봇 리뷰, 병합이다. 일지: docs/journal/2026-12-30-2346-pin-doc-search-server-version.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

### 한 일

- 티켓 02를 `done`으로 닫았다(`8fa9817`). `plan_table.py`는 바꾼 것이 없었다.
- PR 직전 리뷰 둘을 돌리고 지적 1건을 고쳤다(`9b656b8`). 결과는 위 "PR 직전 리뷰" 절이다. `9b656b8`의 pre-commit은 ruff 둘, 카나리아 명세, 헌법 판을 빼고 모두 `Passed`였다(그 커밋의 출력을 손으로 봤다).
- `dev`를 base로 PR #860을 열었다. CI와 봇 리뷰는 아직 읽지 않았고 `@coderabbitai review`도 남기지 않았다.

### 남은 것

`next-session` `merge.md` 2(봇 회차)부터다. 병합은 사용자에게 먼저 묻는다. 사용자가 답하지 않은 질문은 없다.

