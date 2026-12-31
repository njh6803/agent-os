---
paths:
  - "src/agent_os/evaluation/**"
  - "tests/test_evaluation_sets_http.py"
  - "tests/test_evaluations_http.py"
  - "tests/test_evaluation_results_http.py"
  - "tests/test_evaluation_checks_http.py"
  - "tests/test_evaluation_controls_http.py"
  - "tests/test_evaluation_approvals_http.py"
  - "tests/test_evaluation_verdicts_http.py"
  - "tests/test_evaluation_judging_http.py"
  - "tests/test_evaluation_settings_http.py"
  - "tests/test_evaluation_report_http.py"
  - "tests/test_evaluation_comparison_http.py"
  - "tests/report_pages.py"
  - "tests/test_evaluation_llm.py"
  - "tests/evaluation/**"
---

# evaluation 규칙

에이전트 평가의 규칙과 포트가 사는 층이다. 포트는 저장소(`store.py`), 평가 실행의 트레이스와 worker의 잠금(`ports.py`) 셋이다. 원천은 ADR 0069와 `.scratch/answer-eval/spec.md`다. 아래는 확정된 결정이고, 코드와 다르면 코드를 고치거나 ADR을 남긴다.

- **`core`와 `sdk`만 import하고 파일시스템, DB, 웹 프레임워크를 모른다.** 저장은 여기서 선언한 포트(`store.py`)를 어댑터가 시그니처로 만족하고, HTTP 모양은 `admin`이 정한다. 경계는 `pyproject.toml`의 `[tool.importlinter]` 계약이 원천이다.
- **평가의 규칙(파일 읽기, 검사, 판의 판정, 셈, 판정 모델에 보낼 글)을 두고, 바깥에 닿는 코드는 두지 않는다.** 상태 코드, 요청 본문의 꼴, HTTP 문구는 부르는 층의 것이다. 이 층은 판정을 자기 타입(예외, `Problem`)으로 알리고, 파일의 틀린 줄과 어긋난 칸의 까닭 글은 여기서 짓는다.
- **서버가 평가를 지우거나 바꾸는 길과 worker가 줄에 선 평가를 집는 길은 평가의 줄을 잠근 뒤에 상태를 본다(`lock_evaluation`).** 바꾸는 쓰기는 읽은 줄 전체를 적는데 조건은 상태뿐이라, 잠그지 않으면 그사이의 변경이 옛 값으로 돌아간다. 끝났거나 중단된 평가에 시도나 사람의 판정을 적는 길도 같다. 지우기는 그 잠금을 쥔 채 트레이스를 지우고 줄을 지운다. 파일 지우기는 되돌릴 수 없어 이 차례이고, 사이에 죽으면 평가가 남아 다시 지운다.
- **여러 문장으로 응답을 짓는 읽기 가운데 앞에서 읽은 줄이 그대로 있다고 믿는 것(평가의 목록·읽기·항목·실행 하나, 판정할 답의 목록과 답 하나)은 `snapshot()`을 연다.** `transaction()`은 문장마다 그때의 값을 보아, 읽는 사이에 평가와 세트가 지워지면 뒤 문장이 없는 줄을 만나 500이 된다. 평가 세트의 읽기는 사이에 세트가 지워져도 500이 되지 않아 `transaction()`이다(판을 읽기 전이면 404, 읽은 뒤면 판 목록이 빈 200이다).
- **시각은 `core`의 `Clock` 포트에서 읽어 저장소에 넘긴다.** 저장소와 표는 시각을 짓지 않는다.
- **평가의 상태를 바꾸는 쓰기는 읽었던 상태를 조건으로 건다(`replace_evaluation(..., expected=)`).** worker가 같은 줄을 바꾸므로 진 쪽의 요청은 `EvaluationConflict`다. worker가 떠 있지 않을 때의 중지만 worker의 잠금(`WorkerLock.try_hold`)을 쥔 채 커밋까지 적어, 그 사이에 뜬 worker가 그 평가를 집지 못하게 한다. 서버 안에서 잠금을 거는 것은 한 번에 요청 하나이고, 쥔 동안에는 그 잠금을 worker로 읽지 않는다(`run_admin.py`).
- **자리의 결과를 다시 실행할지는 `slots.py`의 `needs_rerun` 하나가 정한다.** worker가 도는 자리와 화면에 보이는 다시 돌릴 수(`retry_runs`)가 같은 판정이어야 한다.
- **저장한 판의 설정과 항목은 `content.py`의 모델로 다시 읽힌다.** 칸을 더할 때는 기본값을 두어 옛 판이 읽히게 한다.
- **시도 하나의 검색 결과와 답에서 읽은 것은 `reading.py`의 `AttemptReading`이고 `evidence_result` 칸에 적는다.** 이름과 달리 출처 적중과 지어낸 출처와 읽은 조각의 수도 든다. 앞 판이 적은 값이 읽혀야 해 필드를 더할 때는 기본값을 둔다. 요약의 숫자는 적어 두지 않고 읽을 때 `summary.py`가 시도에서 센다.
- **도구 호출 검사와 글귀 검사의 결과는 `checks.py`의 모델이고 `tools_result`·`phrases_result` 칸에 적는다.** 답이 있는 자리에만 적는다. 검사마다 어느 자리를 분모에 넣는지는 `summary.py`의 `check_results`가 정하고, 검사마다의 비율과 한결같음과 `varied` 거르기가 그것을 거친다. 판정의 한결같음은 `agreement`가 따로 더한다. 유형별 비율과 `unexpected` 거르기는 `check_outcome`이 거기에 더해 도구 실패인 자리를 통째로 뺀다.
- **설정의 지문은 `fingerprint.py` 하나가 뜨고, 시작할 때의 서버와 시도와 판정의 worker가 같은 함수를 부른다.** 에이전트의 실행이 읽는 설정 파일이 늘면 여기에도 더한다. 지문의 모양을 바꾸면 옛 평가를 다시 돌릴 때 바뀐 것으로 읽힌다. 읽지 못한 파일은 "읽지 못함"이라는 글로 셀 뿐 예외를 내지 않는다.
- **답의 글을 견주기 전의 맞춤은 `plain_text.py`의 `plain` 하나다.** 출처 줄 판독, 글귀 검사, 글귀의 틀린 줄 판정이 같이 쓴다.
- **미리 승인한 도구는 `approvals.py`가 갖는다.** 평가의 줄의 `approved_tools`는 시작할 때 한 번 적고 바꾸지 않아 잠그지 않고 읽어도 된다. 고른 도구를 맞추는 열쇠는 서버 이름과 도구 이름의 쌍이다. 시작 창의 도구 목록(`approvable_tools`)은 도구 서버에 붙지 않는다. 붙어 보면 화면을 보는 것만으로 stdio 서버가 뜬다(ADR 0067).
- **판정 모델에 보낼 글과 응답 읽기는 `judging.py`다.** 지시문의 글자와 자료의 모양은 프로브 `.scratch/answer-eval/probes/answer_and_judge.py`로 잰 것이라 바꾸려면 다시 돌린다(재지 않은 것은 모듈의 독스트링). 평가를 시작할 때 지시문 전체를 평가의 줄에 적고, worker는 세트에서 다시 짓지 않고 그 글을 쓴다.
- **판정만 받을 자리는 `slots.py`의 `remaining_slots`가 `judge_only`로 준다.** '다시 돌리기'가 판정만 다시 받을 답(`retry_verdicts`)은 판정하지 못한 까닭이 적힌 결과 가운데 다시 실행하지 않고 사람이 판정을 적지도 않은 것이다.
- **판정으로 세는 것은 `verdicts.py`의 `counted_correct`·`counted_ungrounded`를 거친다.** 사람의 판정이 있으면 사람의 것, 없으면 모델의 것이고, 사람이 섞였나를 비우면 그 칸만 모델의 것이다. 사람의 판정을 따라야 하는 셈은 `model_correct`를 바로 읽지 않는다. 바로 읽는 것은 모델의 판정 자체를 보는 자리다(예: 한결같음, 모델과 사람의 판정이 같은지, 모델의 판정을 보여 주는 칸, worker가 판정했는지 보는 것). 사람의 판정은 실행(`run_id`)에 붙어 다시 실행한 자리의 앞 시도에 남는다. 적고 지우는 길(`answer_admin.py`)은 평가의 줄을 잠그고 끝났거나 중단된 평가만 받는다. 지울 때 모델의 판정도 까닭도 없는 답이면 까닭을 적는다. 정답률 옆의 '판정이 없는 수'(`not_judged`, `Accuracy.unjudged`)와 다시 돌리기가 까닭이 적혔는지로 세기 때문이다.
- **데이터베이스가 받지 못하는 글자(값이 0인 글자, 짝 없는 서로게이트)와 상한(`content.py`의 상수)은 저장소에 닿기 전에 거른다.** 파일 검사와 저장 경로가 같은 규칙을 부른다.
- **보고서의 값은 `report.py`의 `ReportDocument` 하나에 담는다.** JSON은 그것을 그대로 적고, HTML과 마크다운은 `report_layout.py`가 거기서 지은 문단과 표를 `report_render.py`가 그린다. 형식마다 따로 세면 숫자가 어긋난다.
- **평가 둘 견주기의 비율과 토큰과 시간은 평가마다 `summarize`가, 조건과 회차와 글은 `build_report`가 낸 것을 `comparison.py`와 `comparison_report.py`가 나란히 놓는다(실패 수는 `comparison.py`가 자리의 결과에서 센다).** 따로 세면 결과 화면과 보고서의 숫자가 어긋난다. 항목의 바뀜을 가르는 규칙은 `comparison.py`의 독스트링이다. 배치는 `comparison_layout.py`이고 아래 `Foreign` 규칙을 같이 따른다.
- **배치에 싣는 바깥의 글(운영자, 세트 파일, 모델, 도구)은 `report_layout.py`의 `Foreign`으로 싼다.** `str`에 끼워 넣으면 HTML과 마크다운의 이스케이프를 지나친다. 글을 고르지 않은 보고서는 질문, 요지, 답, 판정의 까닭, 실패의 글, 문서의 이름, 검색 인자를 `ReportDocument`에 아예 담지 않는다(세트와 모델의 이름, 계정, 항목 번호, 유형은 늘 담는다). 검색한 조각의 본문을 담는 칸은 두지 않는다.
