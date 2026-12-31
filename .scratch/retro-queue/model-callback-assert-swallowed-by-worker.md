# model-callback-assert-swallowed-by-worker: 모델 콜백 안에서 단언한 평가 시험은 단언이 틀려도 초록일 수 있다. worker가 그 `AssertionError`를 실패한 시도로 삼킨다

**상태:** 열림
**어디로:** `tests/test_evaluation_controls_http.py`의 `HookedModel`: 콜백이 던진 예외를 담아 두었다가 worker의 한 바퀴가 끝난 뒤 다시 던진다
**승인:** 자체 승인 2026-12-29, 1회차(더함), 일지 2026-12-28-1541-evaluation-stop-resume-review.md. ADR 불필요

`test_마지막_자리를_도는_동안의_중지는_끝남이_된다`가 중지 응답을 콜백 안에서 단언했다. 요청이 409로 거절되어도 그 실패는 모델 호출의 실패가 되고, worker는 그 시도를 실패로 적고 평가를 끝냄으로 닫는다. CodeRabbit이 PR #812 첫 회차에서 잡았고, 그 시험은 응답을 담아 콜백 밖에서 보게 고쳤다.
