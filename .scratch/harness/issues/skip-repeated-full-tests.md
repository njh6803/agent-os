# skip-repeated-full-tests: 커밋 직전에 손으로 전체 시험을 돌리지 않고, 커밋이 돌리는 검사 한 번으로 본다

**What to build:** 지금은 구현을 마친 세션이 셀프 리뷰 전에 전체 시험을 손으로 한 번 돌리고, 이어서 커밋할 때 pre-commit이 같은 검사를 다시 돌린다. 코드를 바꾼 커밋은 한 바퀴에 10분을 넘기므로 같은 답을 두 번 기다린다. 이 티켓이 끝나면 구현을 마친 세션은 고친 코드에 닿는 시험 파일과 빠른 검사만 손으로 돌리고, 전체 시험은 커밋의 pre-commit이 한 번 돌린다.

결정과 까닭은 ADR 0035의 이력 2026-12-25 "커밋 직전의 전체 시험은 손으로 돌리지 않고 커밋이 한 번 돌린다"가 원천이다. 사용자는 이 저장소에도 이 단계를 빼는 것을 2026-12-24에 골랐다(일지 2026-12-25-0158-skip-repeated-full-tests.md).

함께 고치는 글:

- `.claude/skills/implement/SKILL.md`의 끝 전체 실행 문단과 머리 주석
- `CLAUDE.md` 검증 명령의 테스트 줄("변경을 마치고 전체를 볼 때는")과 작업 규약 3("끝나면 검증 명령을 모두 돌린다")
- `tools/run_checks.py` 독스트링의 "변경을 마치고 손으로 전체를 볼 때도 이 러너를 친다"
- 카나리아 명세 `.scratch/harness/probes/canary/implement_full_checks_runner.toml`. 묻는 문단이 바뀌므로 질문과 카나리아를 새 문장에 맞춘다
- 티켓의 "검증 명령이 모두 초록이다" 칸을 표시하는 때. 지금까지는 끝 전체 실행의 결과를 보고 표시할 수 있었다. `implement`에 때를 적고 대기열 `ticket-verify-boxes-before-gate`를 닫는다

하지 않는 것: pre-commit과 CI가 도는 검사, 러너의 동작, 코드를 바꾼 커밋의 시험 시간은 건드리지 않는다. 문서만 바꾼 PR의 CI를 줄이는 일은 다른 티켓이다(ADR 승인이 먼저다).

**대기열:** ticket-verify-boxes-before-gate

**Status:** done

## 수용 기준

- [x] `implement`가 전체 시험을 손으로 돌리라고 하지 않고, 커밋 전에 손으로 칠 것과 커밋의 시험이 실패했을 때 할 일을 말한다
- [x] `CLAUDE.md`의 두 문장이 `implement`와 어긋나지 않는다
- [x] ADR 0035에 이력이 있고, 바뀐 본문 문장("나누는 자리")에 바뀜 표시가 있으며, `tools/check_adr_pointers.py`가 통과한다(앞 이력에는 표시를 달지 않는다, `.claude/rules/adr.md`)
- [x] 바뀐 `implement` 본문이 새 `claude -p` 세션에 실리는 것을 카나리아로 봤다
- [x] 살아 있는 문서에 "구현을 마치면 전체를 손으로 돌린다"는 옛 설명이 남지 않았다
- [x] 사용자가 ADR 0035의 이력 초안을 승인했다
- [x] 검증 명령이 모두 초록이다
