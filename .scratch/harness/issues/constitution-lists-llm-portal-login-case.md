# constitution-lists-llm-portal-login-case: 헌법의 위젯 테스트 페이지 실제 모델 시험 설명에 로그인 모드 사이트의 사례를 더한다

**What to build:** `docs/constitution/operations.md`의 LLM 테스트 절은 `llm_portal` 시험이 익명 사이트의 질문 하나만 본다고 적는다. 지금 그 시험(`web/apps/portal/e2e/calc.llm.ts`)은 로그인 모드 사이트의 사례까지 둘을 돈다. 절을 읽는 사람이 로그인한 뒤의 질문도 실제 모델로 본다는 것을 알 수 있게 설명에 둘째 사례를 더하고, 헌법 개정이므로 결정 기록(ADR 0059)의 이력을 쓰고 판을 올린다. 사용자가 선택 화면에서 "다음 정리 작업에서 넣기"를 골랐다(일지 2026-12-30-2338-live-model-check-and-deploy-guide.md).

**대기열:** constitution-llm-portal-login-case

**Status:** in-progress

## 수용 기준

- [ ] `docs/constitution/operations.md`의 `llm_portal` 설명이 사례 둘(익명 사이트, 로그인 모드 사이트)과 각 사례가 보는 것을 적는다
- [ ] 헌법 판이 올랐고(`docs/constitution/README.md`, 3.4.11), 그 개정의 기록이 ADR 0059의 이력에 있다
- [ ] 사용자가 이력의 초안과 판 올림을 승인했다
- [ ] 대기열 항목 `constitution-llm-portal-login-case`를 닫는다
