# paid-rerun-without-new-cost-approval: 승인받은 유료 실행을 버리고 다시 걸 때 비용을 다시 묻지 않아 승인 때의 어림을 넘겼다

**상태:** 열림
**어디로:** `.claude/rules/probes.md`
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-28-2058-answer-eval-first-report.md. ADR 불필요

한 줄 후보: "유료 실행을 버리고 다시 걸기 전에, 이미 쓴 비용과 새 어림을 보이고 확인받는다." 승인 때의 어림은 0.3달러였고 실제는 약 0.52달러였다(버린 실행 약 0.09달러 포함). 로컬 모델 시험은 같은 확인을 이미 요구한다(`docs/constitution/operations.md` LLM 테스트의 "비용 확인").
