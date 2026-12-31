# 26: worker를 SIGTERM으로 끄면 데이터베이스 연결이 깨끗이 닫힌다

**What to build:** 운영자가 `agent-os worker`를 SIGTERM(컨테이너를 멈추는 신호)으로 끄면 지금은 "Exception closing connection … asyncio.exceptions.CancelledError"와 역추적이 "실행을 중단했다" 줄과 함께 로그에 남는다. 끄는 것은 정상 동작이므로 데이터베이스가 답하면 이 글이 남지 않고 연결이 닫혀야 한다.

본 곳은 티켓 16의 브랜치에서 돌린 관리 화면 e2e의 `test-results/worker.log`다.

원인: 멈춤 신호는 worker의 코루틴을 감싼 범위를 취소한 것이라, 끝날 때의 `database.close()`에도 취소가 다시 들어와 닫기가 도중에 끊겼다. 닫기를 취소에서 가리고, 데이터베이스가 답하지 않을 때를 위해 상한(5초)을 둔다.

**Blocked by:** 02 (worker)

**Status:** done

- [x] 데이터베이스가 답하면, worker가 SIGTERM을 받아 끝날 때 연결 닫기의 로그와 역추적이 남지 않는다
- [x] 데이터베이스가 답하지 않아도 worker는 SIGTERM 한 번에 끝난다. 그때는 닫지 못했다는 역추적이 남는다
- [x] 이를 재는 시험이 있고, 고치기 전에는 실패한다
- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다
