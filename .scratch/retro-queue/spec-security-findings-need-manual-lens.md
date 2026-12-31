# spec-security-findings-need-manual-lens: 명세가 정한 설계의 보안 지적 여섯(Major 하나)이 셀프 리뷰 두 축과 PR 직전 `bug-perf-review`를 지나, 내장 `/security-review`의 브리프에 명세의 설계도 보라고 손으로 더한 물음에서야 나왔다

**상태:** 열림
**어디로:** `.claude/agents/bug-perf-review.md`: 변경에 명세나 ADR이 들었으면 이 서브에이전트가 그 문서가 정한 설계의 보안·개인정보(비밀 값이 화면·명령의 인자·기록에 실리는 길, 토큰이 닿는 범위, 밖으로 나가는 데이터, 무결성 대조의 한계)도 본다. 내장 `/security-review`는 문서 파일의 지적을 규칙으로 뺀다. 새 지침 문장이라 문턱은 다섯 번째 반복이고 그 전에는 회차를 센다. 같은 부류를 명세 검토의 길로 고치려던 만료된 항목은 대기열 0574다
**승인:** 자체 승인 2026-12-28, 만료된 doc-pr-security-lens의 2회차(그 항목이 1회차였다), 일지 2026-12-28-0310-deploy-package-spec.md. 자체 승인 2026-12-29, 3회차, 일지 2026-12-28-2251-step-up-login-spec.md. 자체 승인 2026-12-29, 4회차, 일지 2026-12-29-1315-step-up-login-tickets.md. ADR 불필요 5회차 2026-12-30, 일지 2026-12-30-0915-answer-streaming-design.md(ADR 0075가 정한 설계의 구멍 다섯(MEDIUM 둘, LOW 셋)을 셀프 리뷰 두 축과 `bug-perf-review`는 내지 않았고, `/security-review`를 둘로 나눠 설계를 보라고 손으로 더한 쪽이 냈다). 6회차 2026-12-31, 일지 2026-12-31-0205-answer-streaming-spec.md(명세대로 지었을 때의 구멍 일곱(MEDIUM 하나, LOW 여섯)은 `/security-review`를 손으로 나눠 설계를 보라고 한 쪽이 냈다).

그 세션은 `/security-review`가 띄우는 서브에이전트의 브리프를 둘로 나눠(실행되는 코드의 취약점, 명세가 정한 설계) 지적을 받았다. 다시 돌릴 때 모델 서버의 키를 물음의 기본값으로 화면에 보이라고 읽히는 문장이 Major였다.
