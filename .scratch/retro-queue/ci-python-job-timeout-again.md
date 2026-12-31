# ci-python-job-timeout-again: **CI `python` 잡이 pytest 단계(10938 passed, 1399초)를 지난 뒤 뒤따르는 검사 단계에서 시간 제한 25분에 취소되고 `verify`가 빨갰다**(PR 802 실행 52262704810. 같은 날 다른 PR의 같은 잡은 18분에서 24분 14초에 지났다)

**상태:** 닫힘 (.scratch/harness/issues/ci-pytest-in-two-jobs.md, 2026-12-29, CI의 파이썬 시험을 잡 둘로 나누고 시간 제한은 그대로 뒀다. ADR은 불필요하다고 적었으나 CI를 한 프로세스로 둔다는 ADR 0035의 문장에 닿아 그 이력을 더했다)
**어디로:** `.github/workflows/ci.yml`의 `python` 잡: pytest를 잡 둘로 나눠 한 잡을 짧게 한다(pre-commit의 러너 `tools/run_checks.py`가 프로세스를 나눠 도는 것을 참고한다). `timeout-minutes`를 더 올리는 길은 멈춘 잡을 늦게 끊게 하므로 사용자 판단으로 넘긴다
**승인:** 자체 승인 2026-12-28, ci-python-job-timeout-margin의 7회차, 일지 2026-12-28-1207-worker-service-and-compared-models.md. ADR 불필요
