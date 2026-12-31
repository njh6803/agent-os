# answer-eval 프로브

명세(`.scratch/answer-eval/spec.md`)가 근거로 드는 측정 스크립트다. 규약은 `docs/agents/issue-tracker.md`의 "프로브와 근거", 짓는 규칙은 `.claude/rules/probes.md`다. 앞의 둘은 ADR 0069가 "코드를 읽은 판단이고 돌려 보지 않았다"고 적어 명세에 넘긴 것과 "명세가 정하고 시험으로 확인한다"고 적은 것을 쟀고, 뒤의 둘은 명세가 새로 정하는 규칙(검색 결과와 출처 줄 읽기, 모델의 판정, 파일 크기)의 근거다.

| 프로브 | 재는 것 | 근거로 드는 자리 | 다시 돌 때 | 잰 판 |
|---|---|---|---|---|
| `trace_subfolder.py` | 트레이스 폴더 안의 하위 폴더 `evaluations/<평가>/`에 쓴 실행이 실행 목록과 대화 목록에 섞이는지, 백업의 묶기와 복원이 그 하위 폴더까지 담고 되돌리는지, 묶는 도중에 파일이 사라지면 백업이 어떻게 끝나는지 | 명세 "평가 실행의 트레이스", "지우기와 백업" | `uv run python .scratch/answer-eval/probes/trace_subfolder.py`(몇 초, 데이터베이스와 모델 없음). 리눅스에서는 이 표 아래의 `docker run` 한 줄 | 윈도 10의 파이썬 3.12.10과, 로컬의 서버 이미지 `agent-os-e2e/agent-os-runtime:0.1.0-rc.1`의 파이썬 3.12.16. 2026-12-23, 두 곳 모두 측정 4, 측정 아님 0 |
| `restore_marks_interrupted.py` | 백업에 "도는 중"과 "기다리는 중"으로 든 평가가 복원 뒤 어떤 상태로 돌아오는지, 복원 명령이 자기 SQL의 끝에 갱신문을 덧붙이면 같은 트랜잭션 안에서 "중단됨"으로 바뀌는지, 그 갱신문이 실패하거나 표가 없는 옛 백업이면 어떻게 되는지 | 명세 "복원한 뒤의 평가" | 먼저 `docker compose -f compose.test.yaml up -d --wait`. 그다음 `uv run python .scratch/answer-eval/probes/restore_marks_interrupted.py`(22초쯤) | 윈도 10, 테스트 컨테이너의 PostgreSQL 18, 저장소의 복원 코드 그대로(`LocalBackups.restore_database`). 2026-12-23, 측정 6, 측정 아님 0 |
| `answer_and_judge.py`(가짜 검색 서버 `public_docs_server.py`) | 기본 에이전트가 실제 모델로 낸 답에서, 평가 세트의 읽는 법(칸 이름과 출처 줄 모양)만으로 검색 결과와 출처 줄을 바르게 읽는지. worker가 할 일처럼 core의 `run()`과 `resume()`을 불러, 승인을 묻는 도구에서 멈춘 실행을 허가와 거부로 이어 돌리면 답까지 가는지. 판정 모델을 모델 소스로 한 번 불러 받은 글을 JSON으로 읽는 길과, 라이브러리의 구조화된 출력이 새 모델에서 되는지 | 명세 "검색 결과와 출처 줄 읽기", "미리 승인", "판정 모델을 부르는 법" | 두 번에 나눠 돌린다. 먼저 `uv run --env-file <.env 경로> python .scratch/answer-eval/probes/answer_and_judge.py --out <빈 폴더>`. 그다음 그 폴더의 `answers.json`에서 답을 읽어 보고, 같은 명령에 `--stages judge,others,correct_only --read <맞은 질문 번호>`를 더해 다시 돌린다(고르는 법은 독스트링). 워크트리에서 쓰는 `.env` 경로는 `docs/constitution/operations.md`의 LLM 테스트. 실제 모델을 부른다(모두 돌리면 5달러 안팎, 어림) | 윈도 10, anthropic 1.7.0, langchain-anthropic 1.7.2, langchain-core 1.6.3, mcp 2.3.0. 2026-12-23, 단계별로 돌려 `answers` 측정 134, `pauses` 4, `judge` 168(판정 모델마다 42), `others` 10, `correct_only` 42, `structured` 10, 측정 아님은 모두 0 |
| `set_file_size.py` | 공개 문서 질문 155개를 한 줄에 항목 하나인 파일로 바꾼 크기, 그 글을 관리 API의 JSON 본문에 실은 크기, 글자 다섯 가지가 JSON 글로 옮길 때 느는 배수 | 명세 "평가 세트 파일" | `uv run python .scratch/answer-eval/probes/set_file_size.py <rag-engine의 evals/public-docs 폴더>`. 그 폴더는 읽기만 한다 | rag-engine dev `ca0004a9`의 `evidence.jsonl`(155줄)과 `queries-human.jsonl`. 2026-12-23, 측정 6, 측정 아님 0 |
| `first_report/drive.py` | 단독 배포와 rag-engine 의 compose 를 띄워 공개 문서를 색인하고 `public-docs.jsonl` 을 `claude-haiku-5-5` 로 한 바퀴 돌린 검색 적중·출처 적중·토큰·시간 | `.scratch/answer-eval/reports/` 의 첫 자동 보고서(티켓 05) | 독스트링의 단계를 차례로 친다. Docker, `ANTHROPIC_API_KEY` 가 든 `.env`(경로만 넘긴다), rag-engine 폴더와 그 판의 이미지(`0.1.0-rc.6`), 임베딩 모델 `BAAI/bge-m3` 폴더. 실제 모델을 부른다(한 바퀴 0.43달러 안팎, 2026-12-29 토큰에 공식 단가를 곱한 어림). 이 도구와 세트가 처음 함께 커밋된 `e2de151` 을 체크아웃해 친다. 그 뒤 티켓 24 가 세트에 판정 기준을 넣어, 판정 모델을 적지 않는 이 시작 본문은 거절된다(`run_admin.py` 의 코드를 읽었고 돌려 보지는 않았다) | `b496edf6`, 2026-12-29 |
| `report_mutations.toml`(`tools/mutate.py`의 변이 표) | 평가 보고서의 시험(`tests/test_evaluation_report_http.py`)이 이스케이프, 글 빼기, 멈춘 자리, 깨진 기록, 사람의 판정, 지우는 중의 404를 실제로 재는지 | 티켓 14의 시험 | 테스트 데이터베이스 컨테이너 | 저장소의 판 |
| `comparison_mutations.toml`(`tools/mutate.py`의 변이 표) | 견주기의 시험(`tests/test_evaluation_comparison_http.py`)이 차이의 방향, 답 없는 회차, 항목의 바뀜, 알림, 거절, 글 빼기를 실제로 재는지 | 티켓 15의 시험 | 테스트 데이터베이스 컨테이너 | 저장소의 판 |
| `evals_home_mutations.toml`(`tools/mutate.py`의 변이 표) | 평가 첫 화면의 페이지 시험(`EvalsPage.test.tsx`, `EvalsPage.write.test.tsx`)이 상태마다의 메뉴, 권한, 다시 돌리기의 수, 거절당한 삭제, 쓰기 뒤의 다시 읽기, 겹치는 줄, 세트 읽기 실패를 실제로 재는지 | 티켓 16의 시험 | `pnpm -C web install` | 저장소의 판 |
| `evaluation_result_mutations.toml`(`tools/mutate.py`의 변이 표) | 평가 결과 화면의 페이지 시험(`EvaluationResultPage.test.tsx`)과 첫 화면의 링크 시험이 다시 읽다 실패한 머리, 중지 단추의 조건, 상태 단추의 권한, 끝나지 않은 평가의 비율, 없는 검사의 줄, 판정 토큰, 조사, 링크 주소를 실제로 재는지 | 티켓 20의 시험 | `pnpm -C web install` | 저장소의 판 |
| `compare_screen_mutations.toml`(`tools/mutate.py`의 변이 표) | 견주기 화면과 내려받기 창의 페이지 시험(`EvaluationComparisonPage.test.tsx`, `EvaluationResultPage.report.test.tsx`)과 첫 화면의 메뉴 시험이 차이의 말, 고를 수 없는 짝, 둘 바꾸기, 권한, 다시 읽기 실패, 거르기, 목록의 모든 쪽, 글을 싣기, 판정 없는 수를 실제로 재는지 | 티켓 23의 시험 | `pnpm -C web install` | 저장소의 판 |
| `start_dialog_mutations.toml`(`tools/mutate.py`의 변이 표) | 평가 시작 창의 페이지 시험(`EvalsPage.start.test.tsx`)이 권한, 판정 모델, 항목이 없는 판, 읽기 실패, 읽는 법, worker 알림, 422의 글, 에이전트를 바꾼 뒤의 도구, 판 고정, 확인 단계의 단추, 보내는 중의 수정, 같은 이름 도구를 실제로 재는지 | 티켓 19의 시험 | `pnpm -C web install` | 저장소의 판 |
| `verdict_screen_mutations.toml`(`tools/mutate.py`의 변이 표) | 판정 화면의 페이지 시험(`EvaluationJudgePage.test.tsx`)과 결과 화면의 "판정 보기" 시험이 글쇠를 받지 않는 자리, 도는 평가와 권한의 가드, 끝난 화면의 조건, 저장한 뒤 여는 답, 되돌린 뒤의 칸, 다시 읽다 실패한 머리를 실제로 재는지 | 티켓 22의 시험 | `pnpm -C web install` | 저장소의 판 |
| `evaluation_set_screens_mutations.toml`(`tools/mutate.py`의 변이 표) | 평가 세트 올리기와 읽기 화면의 페이지 시험(`EvalsPage.upload.test.tsx`, `EvaluationSetPage.test.tsx`)이 UTF-8과 크기의 거름, 늦은 검사 답, 409 뒤의 바탕 판, 틀린 줄의 저장 막기, 413, 저장 뒤의 다시 읽기, 권한, 판의 질의, 옛 판 알림, 항목의 쪽, 세트 링크를 실제로 재는지 | 티켓 17의 시험 | `pnpm -C web install` | 저장소의 판 |
| `evaluation_set_edit_mutations.toml`(`tools/mutate.py`의 변이 표) | 평가 세트를 고치는 화면의 페이지 시험(`EvaluationSetPage.edit.test.tsx`)이 떠날 때 묻는 조건, 권한, 창을 열 때의 바탕 판, 다시 읽기 실패, 남의 판 보기, 판을 바꿔 읽는 동안, 이름 끝의 공백을 실제로 재는지 | 티켓 18의 시험 | `pnpm -C web install` | 저장소의 판 |
| `canary/web_admin_permissions.toml`(`tools/canary.py`의 명세) | 관리 화면 규칙(`.claude/rules/web-admin.md`)의 평가 권한 줄이 새 세션에 실리는지 | 티켓 16의 하네스 확인 | 새 `claude -p` 세션 | 2.1.358 |

리눅스에서 `trace_subfolder.py`를 돌리는 명령이다. 워크트리의 절대 경로를 넣는다.

```bash
MSYS_NO_PATHCONV=1 docker run --rm -e PYTHONPATH=/repo/src -e PYTHONDONTWRITEBYTECODE=1 -v "<저장소의 절대 경로>:/repo:ro" --entrypoint python agent-os-e2e/agent-os-runtime:0.1.0-rc.1 /repo/.scratch/answer-eval/probes/trace_subfolder.py
```

## 결과

### 하위 폴더의 트레이스(`trace_subfolder.py`)

- 트레이스 폴더의 실행 목록과 대화 목록은 하위 폴더의 실행 셋을 내지 않았다. 같은 하위 폴더를 뿌리로 준 목록에는 셋이 모두 나왔다(양성 대조). ADR 0069의 판단이 맞다.
- 백업의 묶기와 복원은 하위 폴더까지 글자 그대로 담고 되돌렸다(파일 4개, 하위 폴더 3개). ADR 0069의 판단이 맞다.
- 묶는 도중에 파일이 사라지면 백업이 트레이스 단계의 실패로 끝났다(까닭 `FileNotFoundError`). 지우지 않은 대조는 성공했다.

### 복원 뒤의 상태(`restore_marks_interrupted.py`)

- 지금의 복원은 "도는 중"과 "기다리는 중"을 그대로 되살린다(대조). 그래서 아무것도 하지 않으면 worker가 뜨는 순간 옛 평가가 다시 돌게 된다(worker가 아직 없어 잰 것이 아니라 추론이다).
- 복원 SQL의 끝에 갱신문을 붙이면 그 둘만 "중단됨"이 되고 끝난 것과 중지한 것은 그대로였다.
- 표 이름에 스키마(`public.`)를 붙이지 않은 문장은 오류 없이 아무것도 바꾸지 않았다. 덤프가 앞머리에서 `search_path`를 비워 두기 때문으로 본다. 그 줄(`SELECT pg_catalog.set_config('search_path', '', false);`)은 `docker exec agent-os-test-postgres sh -c 'pg_dump -U agent_os -d agent_os --schema-only | grep -n search_path'`로 손으로 봤다. 틀려도 조용한 자리라 시험이 있어야 한다.
- 갱신문이 실패하면(제약을 어김, 칸이 없음) 복원 전체가 되돌려져 복원 전의 값이 남았다.
- 표가 없는 옛 백업은 `to_regclass`로 표가 있는지 먼저 보는 문장이면 그대로 복원됐다.
- 결과를 본 뒤 바꾼 것. 성공한 복원을 측정으로 세는 표지에 "어지럽힌 값이 사라졌다"를 더했다. 독스트링은 본다고 적었는데 코드가 보지 않던 것을 PR 직전 리뷰가 짚었다. 데이터베이스의 주소와 도구의 컨테이너 이름을 둘 다 환경 변수에서 읽게도 고쳤다. 고친 판으로 다시 돌린 여섯 회차가 모두 측정이었고 결과는 앞과 같았다(2026-12-23).

### 읽는 법과 이어 돌리기와 모델의 판정(`answer_and_judge.py`)

- 답 30개(`claude-opus-5` 11, `claude-haiku-5-5` 11, `claude-sonnet-5-6` 4, `claude-opus-5-6` 4)에서 모두, 칸 이름 둘(문서 이름과 본문)을 함께 가진 객체를 조각으로 보는 규칙이 결과의 `results`를 바로 읽은 것과 같은 조각을 냈고, 출처 줄에서 알아본 문서가 기대한 문서와 같았다. 줄을 첫 쉼표에서 자르는 대조 규칙은 30개 가운데 20개에서 틀렸다. 이 묶음의 문서 제목 46개 가운데 32개에 쉼표가 있다(rag-engine의 `documents.json`에서 손으로 셌다).
- 출처 줄을 바꾼 글 104개도 기대대로였다. 위치를 뺀 것과 제목을 굵게 한 것은 같은 문서로 알아봤고, 갱신일을 바꾼 것과 제목을 지어낸 것은 "검색 결과에 없는 출처"로 셌다.
- 승인을 묻는 도구에서 멈춘 실행 넷은 허가하든 거부하든 답까지 갔다. 거부한 사유의 글이 도구 결과로 모델에게 돌아갔고, 결정한 계정이 결정 이벤트에 남았다. 거부한 두 답이 전문을 읽지 못했다고 밝히고 검색한 조각만으로 답한 것은 `--out`에 남은 `pauses.json`의 글을 손으로 읽어 봤다.
- 판정 모델 넷(`claude-opus-5-5`, `claude-opus-5`, `claude-sonnet-5-6`, `claude-haiku-5-5`)이 낸 응답 168개는 모두 JSON 하나였고, 답을 바꾼 방식에서 나온 기대와 모두 같았다. 그 기대는 원래 답이 맞을 때만 선다. 원래 답 열하나를 요지와 검색한 조각에 대고 손으로 읽었고, 모두 맞았으며 조각에 없는 사실도 없었다. 한 번에 2초 남짓(가장 긴 것 6.2초), 입력 2,600토큰 안팎이었다.
- 조각에 없는 문장을 더한 답 10개에, 답이 말하는 구절 뒤에 그 문장을 붙인 글을 전문 읽기 도구(`get_document`)의 결과로 꾸며 함께 주면 `claude-opus-5-5`가 10개 모두 섞이지 않았다고 했다(`others`). 그 글을 빼고 물은 같은 답 10개는 모두 섞였다고 했다(`judge`의 "없는 문장을 더함"). 그래서 판정 모델에 검색한 조각만 주면, 전문을 읽고 답한 것을 근거 없는 답으로 센다. 실제 문서의 전문을 통째로 준 것은 아니다.
- 자료 없이 "답이 맞나"만 물으면 `claude-opus-5-5`가 42개 가운데 40개에서 기대와 같았다(`correct_only`). 한 번에 2초 남짓이고 가장 긴 것은 8.2초로, 이 프로브의 판정 가운데 가장 길었다. 다른 둘은 조각에 없는 제재(과태료)를 덧붙인 답이고, 그 제재가 요지의 뜻을 바꾼다고 보고 틀림으로 적었다. 프로브의 기대는 맞음이었지만, 섞였나를 따로 묻지 않으면 그렇게 볼 수도 있는 답이다.
- 라이브러리의 구조화된 출력에서 도구 호출을 강제하는 기본 방식은 `claude-opus-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`이 400으로 거부했고 나머지 둘은 받았다. JSON 스키마를 넘기는 방식은 다섯 다 받았다.

못 본 것. 모델은 모두 Anthropic의 것이라, 로컬 모델이 출처 줄의 모양과 JSON을 지키는지는 재지 않았다. 검색 결과의 조각이 구절 하나라 실제 서버의 것보다 짧아, 토큰과 시간은 이 크기의 값이다. 모델의 판정을 사람의 판정과 견주지는 않았다. 기대는 프로브가 답을 바꾼 방식에서 나온 것이라, 사람도 갈리는 답에서 모델의 판정이 얼마나 맞는지는 알 수 없다.

결과를 본 뒤 바꾼 것. `answers`는 첫 판이 칸 이름과 출처 줄의 모양을 스크립트에 박아 두었고, 첫 결과(답 19개)를 본 뒤 평가 세트의 읽는 법처럼 값으로 받게 고치고 작은 모델 하나와 줄을 바꾼 답을 더했다. 맞고 틀림을 가르는 기준(기대한 문서와 같은가)은 그대로이고, 첫 판의 19개도 모두 맞았다(커밋하지 않은 판이라 손으로 본 것이다). `judge`의 `claude-sonnet-5-6` 회차는 처음에 판정 42개를 모두 저장한 뒤 임시 폴더를 지우다 종료 코드 1로 끝나(방금 끈 가짜 서버가 오류 출력 파일을 잠깐 쥐었다) 고친 판으로 다시 돌렸다. `structured`는 처음에 회차로 세지 않아 혼자 돌리면 1로 끝났고, 거부된 까닭이 도구 호출의 강제인지까지 보는 회차로 고쳤다. 여기까지 기준을 바꾼 것은 `structured`의 회차 하나다. 판정 지시문은 모델의 판정을 정답률로 세기로 정한 뒤(일지 2026-12-23-1443) "사람이 판정하기 전에 먼저 읽는 검토자"라는 머리를 빼고 자료의 이름을 넓혀 고쳤고, 고친 글로 `judge`를 네 모델 모두 다시 돌렸다(고치기 전 글로도 넷 다 42개가 기대와 같았다. 커밋하지 않은 판이라 손으로 본 것이다). `others`는 전문의 글을 두 번 고쳤다. 첫 판은 답과 상관없는 문서의 결과로 꾸며 10개 가운데 5개에서, 둘째 판은 같은 문서의 다른 조항 뒤에 문장을 두어 3개에서 섞였다는 답이 나왔다. 그 여덟의 까닭을 읽어 보니 문장이 답이 말하는 조항의 것이 아니라고 옳게 짚고 있어, 재려던 상황(답이 말하는 구절 뒤에 그 문장이 있다)대로 고쳤다. 마지막으로 PR 직전 리뷰가 짚어 셈 둘을 조였다. 검색 횟수는 성공한 호출만 세고, 판정의 표에는 측정인 회차만 더한다. 모델을 다시 부르지 않고, 저장해 둔 답 30개와 판정 220개를 고친 셈에 다시 넣었더니 측정의 수와 결과가 그대로였다. 트레이스 34개에 든 검색 호출 49번은 모두 성공이었다(손으로 봤다. 다시 센 스크립트는 커밋하지 않았다). PR의 봇 리뷰가 짚은 둘도 고쳤다. 판정에 쓰는 원래 답은 읽어 보고 `--read`로 적은 것만이다(전에는 맞는 낱말이 들어 있으면 맞는 답으로 쳤다). 모델을 부르다 실패한 회차는 까닭과 함께 저장하고 측정 아님으로 센다(전에는 하나가 실패하면 나머지 결과도 저장되지 않았다). 이때도 모델을 다시 부르지 않았고, 같은 원본을 고친 셈에 다시 넣자 측정의 수와 결과가 그대로였다. 실패의 처리는 가짜 모델로 호출 하나를 끊어 고치기 전 판과 견줘 봤다(손으로 봤다).

### 파일 크기(`set_file_size.py`)

- 바꾼 파일은 83,044바이트, 그 글을 실은 본문은 86,472바이트로 앞단 nginx가 받는 본문(1MiB)의 8.2%다. 요지 50개의 자리에는 120자의 같은 글을 넣었다.
- JSON 글로 옮기면 큰따옴표와 줄바꿈과 역슬래시는 두 배가 됐고 한글은 늘지 않았다. 제어 문자(`\x01`)는 여섯 배가 됐다.
- 결과를 본 뒤 바꾼 것. 배수를 세는 회차의 표지가 늘 참인 조건이라고 셀프 리뷰가 짚어, 옮긴 글을 다시 읽으면 넣은 글과 같은지로 바꾸고 제어 문자를 더했다. 앞의 네 글자의 배수는 그대로였다.

### 첫 자동 보고서(`first_report/drive.py`)

- 숫자와 읽는 규칙의 확인은 `.scratch/answer-eval/reports/2026-12-29-public-docs-claude-haiku-5-5.md`가 원천이다. 실제 문서 검색 서버의 조각에서도 근거 구절과 출처 줄은 명세대로 읽혔다. 못 찾음 8개와 검색 결과에 없는 출처 4개의 실행 기록을 받아 따로 대 본 확인 스크립트는 세션의 것이라 커밋하지 않았다(손으로 돌려 봤다).
- 결과를 본 뒤 바꾼 것. 첫 판은 문서 제목을 `title` 폼 칸으로 보냈는데 올리기 API에 그 칸이 없어 제목이 파일 이름이 됐다. 평가를 28건에서 버리고 `metadata.title`로 보내게 고친 뒤, agent-os만 내리는 `os-down` 단계를 더해 다시 돌렸다. 색인은 남긴 채 같은 46개 파일을 다시 올려 제목만 바꿨다(재색인 없음). 운영자 비밀번호는 서버의 규칙을 늘 채우게 뒤에 `A1!`를 붙였다.

### 손으로 본 것

프로브로 짓지 않고 명령으로 본 것이다. 명세가 근거로 든다.

- **데이터베이스가 받지 못하는 글자**(명세 "저장"). 테스트 컨테이너의 PostgreSQL 18은 JSONB에 값이 0인 글자와 짝 없는 서로게이트를 받지 않았다. 셋째 줄은 짝이 맞는 이모지이고 받았다(대조).

```bash
docker exec agent-os-test-postgres psql -U agent_os -d agent_os -c "select '\"\\u0000\"'::jsonb"
docker exec agent-os-test-postgres psql -U agent_os -d agent_os -c "select '\"\\ud83d\"'::jsonb"
docker exec agent-os-test-postgres psql -U agent_os -d agent_os -c "select '\"\\ud83d\\ude00\"'::jsonb"
```

- **긴 줄에 출처 줄 모양을 대 보는 시간**(명세 "검색 결과와 출처 줄 읽기"). 쉼표가 되풀이되는 줄에서 2,000자는 0.02초, 4,000자는 0.09초였고, 32,000자는 세 번 쳐 5.1초에서 5.9초 사이였다. 길이가 두 배면 네 배쯤 걸린다.

```bash
uv run python - <<'EOF'
import sys, time
sys.path[:0] = [".scratch/answer-eval/probes"]
import answer_and_judge as probe
for size in (2000, 4000, 32000):
    line = probe.plain("1. " + "가," * (size // 2))
    begun = time.perf_counter()
    probe.line_shape(probe.READING.line).fullmatch(line)
    print(size, round(time.perf_counter() - begun, 2))
EOF
```

- **자리 사이를 가르는 글자가 없는 모양**(명세의 같은 절). 모양이 `{번호} {제목} {위치} (갱신일 {갱신일})`(공백은 지우고 대 보아 가르는 글자가 남지 않는다)이고 줄이 숫자만 이어지는 경우다. 판독을 정규식으로 하던 판(PR #794의 첫 커밋)은 250자에 0.06초, 500자에 0.4초에서 0.5초, 1,000자에 3초에서 4초였고(두 번 쳤다), 길이가 두 배면 일곱에서 여덟 배쯤 걸렸다. `{번호}{제목}{위치}{갱신일}`은 1,000자에 8초였다(한 번). 지금 판(닿을 수 있는 위치를 조각마다 옮긴다)은 아래 명령에서 두 모양 모두 2,000자에 0.01초가 안 된다.

```bash
uv run python - <<'EOF'
import time
from agent_os.evaluation.retrieval import Piece
from agent_os.evaluation.source_lines import cited
pieces = [Piece(document="a.docx", text="본문", title="제목", updated_at="2026-10-01")]
for shape in ("{번호} {제목} {위치} (갱신일 {갱신일})", "{번호}{제목}{위치}{갱신일}"):
    for size in (500, 1000, 2000):
        begun = time.perf_counter()
        cited("1" * size, pieces, shape)
        print(shape, size, round(time.perf_counter() - begun, 4))
EOF
```
