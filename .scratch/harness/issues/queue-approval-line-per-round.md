# queue-approval-line-per-round: 대기열 항목의 회차를 일지마다의 회차 파일에 적어, 나란히 도는 브랜치가 부딪히지 않게 한다

**What to build:** 지금은 같은 대기열 항목에 회차를 더하는 두 브랜치가 승인 줄 한 줄에서 부딪힌다. 회차를 항목 파일 옆의 회차 파일(`<ID>.<일지 이름>.md`)에 한 줄에 하나씩 적고, `tools/queue_open_rows.py`가 그 줄을 세어 승인 줄의 회차에 더한다. 승인 줄은 처음 승인만 들고 더는 늘지 않는다. 회차마다 한 줄을 본문 끝에 더하는 꼴은 여전히 충돌해서 고르지 않았다(`.scratch/harness/probes/queue_round_merge.py`).

**대기열:** queue-approval-line-conflict-again

**Status:** done

- [x] 프로브가 "회차마다 한 줄"은 충돌하고 "회차 파일"은 충돌하지 않는 것을 다시 낸다
- [x] `queue_open_rows.py`가 회차 파일의 줄을 더한 회차, 만료 날짜, `--search`를 낸다. `--queue`와 `--ref` 모두 같다
- [x] 항목 파일이 없는 회차 파일, 회차 줄이 없는 회차 파일, 이름 꼴이 어긋난 파일은 조용히 빠지지 않고 알린다
- [x] 저장소 상태 시험(`tests/test_retro_queue_names.py`)이 회차 파일을 지나간다
- [x] 폴더 README와 `retro` 스킬이 새 꼴을 적고, "승인 줄에 회차를 더한다"는 옛 표현이 살아 있는 문서에 남지 않는다
- [x] ADR 0045의 이력과 본문 포인터를 사용자가 승인한다
- [x] `wait-ci-request-comment-before-skip-check-run`의 8회차를 새 꼴로 적는다(PR njh6803/agent-os#889, 요청 코멘트 2026-12-31T12:34:34Z, 건너뜀 체크런 12:34:37Z, 도구는 종료 4였고 CodeRabbit 요약 코멘트는 12:35:02Z에 한도 초과를 알렸다. 시각 셋은 2027-01-01에 `gh api`로 확인했고 종료 4는 앞 세션의 지시문이 적은 값이다)
