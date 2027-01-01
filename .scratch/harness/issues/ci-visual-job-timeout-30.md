# ci-visual-job-timeout-30: CI visual 잡의 시간 제한을 20분에서 30분으로 올린다

**What to build:** CI `visual` 잡(`.github/workflows/ci.yml`, 화면 사진 비교 넷)이 20분 제한에 닿아, 사진이 맞는지 다 보기 전에 취소되고 `verify`가 빨개졌다. PR #910의 실행 53123915725 첫 시도와 #909 병합의 실행 53118644063이 그렇게 취소됐다. 2027-01-01 사용자가 제한을 올리라고 했다(일지에 원문). 이 PR은 값을 30분으로 올리고, 근거 프로브를 다시 돌려 README 행에 적고, 대기열 항목을 닫는다. 30이라는 값은 에이전트가 골랐다.

**대기열:** ci-visual-job-timeout-margin

**Status:** done

## 수용 기준

- [x] `visual` 잡의 `timeout-minutes`가 30이고, 그 잡의 주석이 까닭(잰 최대, 머리 주석의 네 배 규칙과 다른 값인 것, 어림인 것)을 적는다
- [x] `ci.yml` 머리 주석이 2027-01-01에 잰 잡 가운데 네 배에 못 미치는 잡을 바로 적는다
- [x] 프로브 `.scratch/harness/probes/ci_job_durations.py`를 다시 돌린 결과를 `.scratch/harness/probes/README.md`의 그 프로브 행에 적는다
- [x] 대기열 `ci-visual-job-timeout-margin`의 상태 줄이 이 티켓으로 닫힌다
- [x] 검증 명령이 모두 초록이다(pre-commit의 결과와 ruff 둘)
- [x] PR 본문 "남긴 위험"에 정말로 멈춘 잡을 10분 늦게 끊게 된다는 것과 30분이면 충분하다는 것이 어림이라는 것을 적는다

## 확인한 근거 (2027-01-01)

- 프로브 출력(`ci_job_durations.py 40`)은 `.scratch/harness/probes/README.md`의 그 프로브 행에 있다.
- 취소된 실행 둘은 대기열 `ci-visual-job-timeout-margin`의 본문에 있다(그 항목을 쓴 세션이 GitHub의 단계 기록을 읽었다).
- `timeout-minutes` 값을 단언하는 시험은 없다(`tests/`를 grep했다).
