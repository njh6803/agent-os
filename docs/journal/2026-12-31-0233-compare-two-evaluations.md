# 일지: 평가 둘을 견준 숫자와 그 보고서를 낸다 (answer-eval 15)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 앱은 "사용자 입력이 아니다"라고 표시했다. 이 글을 쓴 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/15-compare-two-evaluations.md
>
> 다음 작업: .scratch/answer-eval/issues/15-compare-two-evaluations.md. 평가 둘을 견준 숫자와 그 보고서를 낸다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/answer-eval/issues/15-compare-two-evaluations.md
> 브랜치: feature/15-compare-two-evaluations
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0007-report-file-in-three-formats.md의 "이 세션이 고른 것"
> 이어받을 상태: answer-eval 16(브랜치 feature/16-evals-menu-and-home-screen)이 다른 세션에서 돌고 있다. openapi.json과 api-client 생성물이 겹치면 나중에 병합하는 쪽이 dev를 합친 뒤 생성물을 다시 만든다. 사용자의 PC 몫이라 다음 작업을 고를 때 열지 않는 것이 둘 있다: 티켓 .scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md(브랜치 feature/01-gemma4-new-file-on-24gb-gpu, tools/llm_local.py), 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 뺀다). 두 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 인계하거나 새 세션을 열 때는 이 내용을 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

세션 제목은 `feature/15-compare-two-evaluations`였다.

## 한 일

- `GET /evaluation-comparison`(`compare_evaluations`, '보기')와 `GET /evaluation-comparison/report`(`read_comparison_report`, '평가 관리')를 더했다. `evaluation/comparison.py`(셈), `comparison_admin.py`(읽기), `comparison_report.py`(값), `comparison_layout.py`(문단과 표), `admin/evaluation_comparisons.py`(라우트). 권한 표, `openapi.json`, api-client 생성물, 규칙 파일 셋(`admin`, `evaluation`, `http`)을 함께 고쳤다
- 두 보고서가 같이 쓰게 `report_render.py`는 제목과 문단을 받고, `report_layout.py`의 도우미 몇을 공개했고, `run_admin`의 줄 짓기(`evaluation_rows`)와 `report_admin`의 `read_records`·`report_file`을 공개했다
- 시험 `tests/test_evaluation_comparison_http.py`, 보고서 시험과 나눠 쓰는 `tests/report_pages.py`, 변이 표 `.scratch/answer-eval/probes/comparison_mutations.toml`

## 이 세션이 고른 것 (사용자에게 묻지 않았다. PR 본문에 옮긴다)

- 차이는 견줄 평가에서 기준을 뺀 값이다. 비율의 차이는 백분율이 아니라 비율의 차이(-1~1)이고 화면·보고서는 %p로 적는다
- 항목은 나빠짐, 나아짐, 같음, 견줄 수 없음의 차례다. 확정한 그림이 나빠짐을 먼저 보인다
- "판정 모델이나 지시문이 다르다"는 두 평가 모두 판정 모델이 있을 때만 알린다. 한쪽에 판정이 없으면 견줄 정답률이 없다
- "도는 동안 설정이 바뀌었다"에는 판정 모델의 설정이 바뀐 것도 넣었다
- 잴 수 없는 회차는 판정이 없는 답과, 검사를 셀 수 없는 답(도구 실패, 재지 않은 옛 값)이다
- 평가를 자기 자신과 견주는 것은 막지 않았다
- 거절의 차례는 없는 평가(404), 다른 세트(422), 돌고 있거나 돌지 않은 자리(409)다

## 검사

- 첫 시험(견주기 경로)은 404로 빨강, 견준 보고서 시험 9개는 빨강을 본 뒤 구현했다. 구현 뒤에 쓴 시험은 변이 11개로 봤고 모두 기대대로 빨강이다
- `pnpm -C web verify` 첫 실행에서 `ConversationPage.test.tsx`의 시험 하나가 빨갰고(다른 시험이 남긴 요청), 그 파일만 다시 돌리니 55개가 통과했다. 이 변경이 건드리지 않은 시험이다
- `ANTHROPIC_API_KEY="$AGENT_OS_ANTHROPIC_KEY" uv run pytest -m llm -rs`: 첫 실행 21 passed, 4 failed. 넷 모두 컨테이너에 `mcp-server-everything`이 없어서였다(실패 글의 `FileNotFoundError`). `npm install --global @modelcontextprotocol/server-everything@2.3.0` 뒤 `--last-failed`로 4 passed. LLM 토큰 합계는 첫 실행 228,030(입력 223,148, 출력 4,882)과 둘째 62,462(입력 61,558, 출력 904)다. 첫 실행에서 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다. 셀프 리뷰를 반영한 뒤에 돌렸다
- 카나리아 셋(`admin_rule_evaluation_run_routes`, `evaluation_rule_layer`, `http_rule_evaluation_permission`): 각 통과 4. 사전 확인은 규칙 셋을 원천으로 든 16개를 모두 돌렸고 `http_rule_backup_schedule_router`와 `http_rule_manage_backups` 둘이 실패였다(14의 일지에 있는 것이고 이 변경은 그 구절을 건드리지 않았다)

- 첫 커밋은 검사가 모두 Passed였는데 만들어지지 않았다. 출력 첫 줄이 `bug: pre-commit's script is installed in migration mode`였고 `.git/hooks/`에 `pre-commit.legacy`와 `commit-msg.legacy`가 있었다(내용은 pre-commit이 쓴 스크립트와 같았다. `ls`와 `head`로 손으로 봤다). 두 파일의 시각이 02:49로 카나리아를 돌린 때라, 거기서 띄운 `claude -p` 세션의 시작 훅(`tools/hook_session_web_deps.py`가 `pre-commit install`을 친다)이 겹쳐 설치한 것으로 어림한다(재지 않았다). `uv run pre-commit install -f --hook-type pre-commit --hook-type commit-msg`로 지우고 다시 커밋했다

## 셀프 리뷰 (`/code-review origin/dev`, 기점 2f63809, 작업 트리)

고친 것:
- 카나리아 `admin_rule_evaluation_run_routes`가 옛 문구 "평가 경로는 열다섯이다"를 기대했다(표준 축 Major)
- 견준 보고서에 걸린 시간의 설명이 없었고, 정답률 칸에 '답 없음 / 판정하지 못함'과 도구 실패로 판정된 수가 없었다(명세 축 Minor 둘)
- 계약에 실리는 모델의 독스트링 넷이 두 줄이었다(표준 축 Minor)
- 견준 보고서 409 시험이 상태 코드만 봤다(표준 축 Minor)
- `item_texts`의 `several` 인자를 없앴다(불리언 플래그, 표준 축 Minor)
- 실행 기록 읽기, 도는 상태 집합, 조건 표의 줄, 비율의 차이를 두 곳에서 하던 것을 한 곳으로 모았다(냄새)
- 사실 문장: `evaluation.md`의 "`summarize`가", `comparison.py`의 "결과 화면의 것과 같다", `comparison_layout.py`의 "그림을 따른다", "서로를 기다리지 않는다", `build_comparison_report`의 독스트링
- `.scratch/answer-eval/probes/README.md`에 변이 표 줄(명세 축이 축 밖으로 냄)

남긴 것:
- 견준 보고서의 조건·모델카드 표는 그림에 없지만 뒀다. 어느 쪽이 어느 모델과 판정 모델인지 파일만 읽고 알 수 없다(명세 축 Nit)
- `_failed`가 `report.py`의 `failed_count`와 같은 셈이다(냄새). 한 줄이라 두었다

### 인계 (커밋 뒤)

- 커밋 `92e924e`가 pre-commit을 지났다(pytest Passed 967.4s, web-verify Passed 396.0s, pyright Passed. 커밋 출력에서 봤다). `hook_handoff` 계기(컨텍스트 573,722 토큰, 문턱 200,000)가 와서 남은 단계를 새 세션에 넘긴다
- 남은 것: (1) 티켓 15의 체크박스를 표시하고 `done`으로 바꿔 커밋(`tools/plan_table.py`도 돌린다), (2) 변이 표 `comparison_mutations.toml`과 `report_mutations.toml`(보고서 코드를 옮겼다)의 전체 실행, (3) PR 직전 리뷰(CodeRabbit CLI가 없으면 `/security-review`와 `bug-perf-review`), (4) `dev`를 base로 PR 열기, 봇 회차, CI 대기, (5) 병합
- **병합은 사용자에게 먼저 묻는다**
- answer-eval 16(`feature/16-evals-menu-and-home-screen`)이 `openapi.json`이나 api-client 생성물을 겹쳐 고쳤으면 나중에 병합하는 쪽이 `dev`를 합친 뒤 생성물을 다시 만든다
- 사용자가 직접 친 말과 답하지 않은 질문은 없다. 이 세션은 사용자의 PC에 붙지 않았다. 이 세션의 제목은 `feature/15-compare-two-evaluations`였다. 스크래치패드에서 이어 쓸 것은 없다
