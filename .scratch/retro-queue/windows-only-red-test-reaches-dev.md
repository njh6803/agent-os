# windows-only-red-test-reaches-dev: bash가 낸 폴더 이름을 `C:/…` 꼴로 기대한 시험이 리눅스 CI를 지나 dev에 들어왔고, 이 PC(Git Bash는 `/tmp/…`)에서 다른 기능의 커밋을 막았다

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. CI는 리눅스뿐이라 윈도에서만 빨간 시험을 보는 자리가 pre-commit뿐이다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-31-1800-end-to-end-check-and-guides.md(그 단언은 같은 PR에서 사용자 결정으로 고쳤다). 2회차 2026-12-31, 같은 일지(`test_manage_offline.py`의 가짜 `mv`가 윈도의 `bin\bash.exe`에서 `/usr/bin/mv`에 가려졌다. 같은 PR에서 사용자 결정으로 고쳤다). 자체 승인 2027-01-01, 3회차, 일지 2026-12-31-2019-backup-and-diagnostics.md(`#899`의 가짜 docker가 돌린 윈도 파이썬이 줄 끝에 `\r`를 붙여 `setup` 시험들이 dev에서 빨갰다). ADR 불필요
