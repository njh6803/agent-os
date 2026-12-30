---
paths:
  - "src/agent_os/worker/**"
  - "tests/worker/**"
  - "tests/evaluation_support.py"
  - "tests/test_evaluations_http.py"
  - "tests/test_evaluation_results_http.py"
  - "tests/test_evaluation_checks_http.py"
  - "tests/test_evaluation_controls_http.py"
  - "tests/test_evaluation_approvals_http.py"
  - "tests/test_evaluation_verdicts_http.py"
  - "tests/test_evaluation_judging_http.py"
  - "tests/test_evaluation_settings_http.py"
  - "tests/test_evaluation_llm.py"
---

# worker 규칙

줄에 선 평가를 돌리는 앱이다(ADR 0069). 일감을 집는 차례와 자리 하나를 도는 차례는 `worker/runner.py`와 `.scratch/answer-eval/spec.md`의 "worker"가 원천이다. 아래는 뒤 티켓이 고칠 때 지킬 것이다.

- **`evaluation`과 `core`와 `sdk`만 import한다.** 바깥에 닿는 것은 모두 `main.py`가 지어 넘긴다. `server`는 worker를 모른다. 경계는 `pyproject.toml`의 `[tool.importlinter]` 계약이 원천이다.
- **실패할 수 있는 일은 시도의 줄을 적은 뒤에 한다.** worker가 도중에 죽으면 끝난 때가 없는 시도가 남고, 다음에 그 평가를 집을 때 "도중에 끊김"으로 닫는다. 아래의 계정 물음은 읽기만 하고, 막힌 계정에는 시도를 만들지 않으려고 앞에 묻는다.
- **설정의 지문은 시도의 줄을 적기 앞에 뜬다.** 그래서 뜨는 일(`evaluation/fingerprint.py`)은 예외를 내지 않는다. 판정 모델의 지문은 판정을 부른 바퀴와 함께 적는다. 판정만 다시 받는 답에는 그때의 지문이 남는다.
- **이벤트를 받는 동안에는 데이터베이스를 기다리지 않는다.** core는 이벤트와 이벤트 사이의 기다림을 허락하지 않는다(`channel.md`).
- **평가의 상태는 읽었던 상태를 조건으로 바꾼다.** 서버가 같은 줄을 바꾼다.
- **서버도 worker의 잠금을 잠깐 잡는다.** worker가 떠 있는지 볼 때와 worker 없이 평가를 중지할 때다(`evaluation.md`). 그래서 worker는 뜰 때 잠금을 못 잡아도 잠시 거듭 잡아 본 뒤에 포기한다.
- **계정이 지금도 결정할 수 있는지는 넘겨받은 `may_decide`로 묻는다.** 계정 표와 권한 표는 `http`에 있어 `main.py`가 둘을 묶어 넘긴다. 미리 승인한 도구가 있는 평가만, 자리를 시작할 때와 결정을 낼 때마다 묻는다. 판정만 받는 자리는 도구를 부르지 않아 묻지 않는다. 운영자의 이름으로 도구를 부르게 하는 길을 더하면 같은 물음을 거친다. 막혔으면 결정을 내지 않고 평가를 중단됨(`account_blocked`)으로 둔다.
- **로그에는 평가와 실행의 식별자, 항목 번호, 실패한 원인만 싣는다(원칙 V).** `run()`과 `resume()`, 판정 모델을 만들고 부르다 난 예외는 시도에 구성 오류면 첫 줄, 그 밖은 종류의 이름만 적는다(`worker/failure.py`의 `failure_line`). 실행이 `run_failed`로 끝난 시도는 core가 그 이벤트에 적은 글을 적는다(데이터베이스가 받지 못하는 글자만 바꾼다).
- **판정은 `worker/judge.py`다.** 판정을 부른 바퀴를 먼저 적고 부른다. 적은 뒤 worker가 죽으면 다음에 그 평가를 집을 때 까닭을 적고 그 바퀴에서는 다시 부르지 않는다. 판정이 안 된 것은 평가를 멈추지 않고 그 시도의 까닭으로 남는다.
- **시험의 자리는 둘이다.** 대부분은 관리 API로 시작하고 worker의 한 바퀴를 시험 안에서 돌린다(`tests/evaluation_support.py`). 프로세스의 바깥 행동(잠금, 신호, 진단, 로그)만 `tests/worker/`가 진짜 프로세스로 본다.
