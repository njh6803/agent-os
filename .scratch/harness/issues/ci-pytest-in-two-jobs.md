# ci-pytest-in-two-jobs: CI의 파이썬 시험을 잡 둘로 나눠 25분 제한에서 멀어지게 한다

**What to build:** CI의 `python` 잡(`.github/workflows/ci.yml`)은 파이썬 시험 전체를 한 줄로 돌리고, 25분을 넘으면 GitHub이 취소한다. PR #802의 실행 52262704810은 시험이 모두 통과한 뒤 다음 검사를 돌다가 취소되어 필수 검사 `verify`가 빨갰다. 그 뒤 PR #804에서도 24.5분이 걸렸다. 시험을 잡 둘로 나눠 나란히 돌린다. 잡마다 지금처럼 한 프로세스로 돈다(ADR 0035가 CI를 한 프로세스로 두는 까닭을 지킨다). 시간 제한 25분은 올리지 않는다.

어느 시험도 두 잡에서 빠지지 않아야 한다. 새 잡이 폴더 둘(`tests/tools`, `tests/widget_admin`)을 맡고 `python` 잡이 그 폴더를 뺀 전부를 맡게 해, 새 시험 파일과 새 폴더가 저절로 한쪽에 든다. 두 명령이 서로의 나머지인지는 저장소 상태 시험이 본다.

**대기열:** ci-python-job-timeout-again

**Status:** in-progress

## 수용 기준

- [x] CI의 파이썬 시험이 잡 둘로 나뉘어 돌고, 두 잡이 고른 시험을 합치면 `uv run pytest -q`가 고른 시험과 같다(겹침도 빠짐도 없다). 이 PR의 CI 로그의 통과 수로 확인한다. 실행 52364934365에서 3417개와 7527개가 통과했고, 합 10944개가 같은 커밋(`442ab4b0`)에서 `uv run pytest -q --collect-only`가 모은 수와 같다
- [x] 두 잡의 pytest 명령이 서로의 나머지라는 것을 저장소 상태 시험이 판정한다. 그 시험이 어긋난 모양에서 실제로 빨개지는 것을 변이로 본다(`.scratch/harness/probes/ci_python_split_mutations.toml`)
- [x] 새 잡이 `verify`의 `needs`에 든다. 빠지면 `verify`가 빨개진다(이미 있는 판정)
- [x] dev로 가는 문서만의 PR에서는 두 잡이 모두 `repo_docs` 마커의 시험만 돌린다
- [x] 이 PR의 CI에서 두 잡이 걸린 시간을 읽어 적고, 긴 쪽이 25분 제한에서 얼마나 떨어졌는지 적는다. 같은 실행에서 `python` 741초(12.4분), `python-tools-widget-admin` 634초(10.6분)다. 긴 쪽이 제한에서 12.6분 떨어져 있다
- [x] 잡별 시간을 재는 프로브(`.scratch/harness/probes/ci_job_durations.py`)가 새 잡도 잰다
- [x] CI의 잡 수와 "한 프로세스"를 적은 살아 있는 문서(`ci.yml` 주석, `docs/constitution/`, `merge.md`, `CLAUDE.md`)가 새 모양과 맞는다
- [ ] ADR 0035의 이력에 이 결정과 대가를 적고 사용자가 승인한다
- [x] 대기열 `ci-python-job-timeout-again`의 상태 줄이 이 티켓으로 닫힌다
- [ ] 검증 명령이 모두 초록이다
