# interrupt-signal-before-loop-wait: **`tests/channel/cli/test_interrupt.py`의 `test_표준_에러를_읽는_쪽이_떠나도_중단의_꼴로_끝난다`가 이 시험과 상관없는 커밋의 pre-commit에서 "자식이 30초 안에 끝나지 않았다"로 한 번 빨개 커밋을 막았다. CLI의 중단 처리기는 신호가 이벤트 루프가 잠들기 바로 앞에 오면 루프를 깨우지 못한다**

**상태:** 닫힘 (.scratch/mcp-shutdown/issues/04-signal-wakes-sleeping-loop.md, 2026-12-29, CLI와 worker가 도는 동안 깨움 서술자를 달아 잠들기 직전의 신호도 루프를 깨운다. 신호의 때를 정해 올리는 시험을 더했다)
**어디로:** `src/agent_os/channel/cli/interrupt.py`의 `_run_catching`: 루프가 도는 동안 신호가 루프를 깨우게 한다(asyncio가 `add_signal_handler`에서 쓰는 깨움 서술자, `signal.set_wakeup_fd`). 제품 코드라 티켓은 그 동작을 만든 기능 폴더(`.scratch/mcp-shutdown/issues/`)의 다음 번호다. 신호의 때를 정해 멈춤을 다시 내는 시험을 먼저 쓴다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-29, 1회차(고침), 일지 2026-12-29-1237-upload-sends-token-copies.md. ADR 불필요

신호가 `epoll_wait` 바로 앞에 오면 C 처리기만 돌고 파이썬 처리기는 다른 일이 루프를 깨울 때까지 미뤄진다. 커밋하지 않은 스크립트로 신호의 때를 정해 손으로 봤다. 직전이면 세 번 모두 멈췄고, 기다리는 도중이거나 깨움 서술자를 달아 두었으면 멈추지 않았다. 커밋을 막은 실패가 바로 이것이었는지는 어림이다(시험의 자식을 2,159번 띄웠지만 다시 나지 않았다). worker의 `run_stoppable`(SIGTERM)도 같은 길이다. 사람은 한 번 더 누르면 깨어난다. 같은 파일의 닫힌 0531은 시각을 견주는 단언이 원인이라 다른 일이다.
