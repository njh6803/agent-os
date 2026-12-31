# probe-missing-situation-mark: 백업·진단 프로브가 재려는 상황이 났는지 단언하지 않은 회차를 측정으로 셌고, 셀프 리뷰와 PR 직전 리뷰가 잡았다

**상태:** 열림
**어디로:** `tools/hook_probe_conclusion.py`의 프로브 README 알림에 한 문장을 더한다: 표를 적기 전에 회차마다 재려는 상황이 났다는 것(멈춘 상태를 재면 멈췄는지, 줄을 세면 1개 이상인지)을 단언했는지 본다(`.claude/rules/probes.md` 첫 항목). 결과를 적는 순간에 붙이는 계기다
**승인:** 자체 승인 2027-01-01, 0223의 5회차, 일지 2026-12-31-2019-backup-and-diagnostics.md. ADR 불필요

`0223`은 `.claude/rules/probes.md`를 새로 두어 닫혔는데 그 첫 항목이 다시 어겨졌다. `.scratch/deploy-package/probes/backup_diag_real/probe.py`의 첫 판은 로그 줄이 0개여도 로그 판정이 통과했고, "서버를 멈췄을 때" 회차 둘은 멈춘 것을 단언하지 않았다.
