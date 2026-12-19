# spec-names-new-implementation-paths: **ops-backup-upgrade 명세가 아직 없는 구현 파일의 경로(층과 포트의 새 모듈 셋, 견본을 뽑는 새 스크립트, 새 시험 파일 이름)를 적어 to-spec의 경로 규칙을 어겼고, 셀프 리뷰 표준 축이 Major로 잡았다**

**상태:** 만료 2026-12-19 (ADR 0036)
**어디로:** `tools/`의 알림 검사 후보: 명세(`.scratch/<slug>/spec.md`)의 백틱 경로 가운데 저장소에 없는 것을 알린다(시험 파일과 프로브 폴더는 뺀다). 같은 규칙을 티켓 쪽에서 보는 열린 `ticket-cites-path-spec-did-not-assign`의 검사와 한 검사로 지을 수 있다. 거짓 양성이 많을 수 있어 막는 게이트로 만들지 않는다. 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-04, 1회차, 일지 2026-12-04-0450-ops-backup-upgrade-spec.md. ADR 불필요

`.claude/skills/to-spec/SKILL.md` 63행은 구현 파일의 경로를 적지 않고 규칙 문서·ADR·테스트 선례의 경로만 적게 한다(대기열 30). 닫힌 30과 그 뒤를 이은 400은 그 규칙이 너무 좁아 리뷰가 오탐을 낸 일이었고, 이 항목은 규칙을 실제로 어긴 일이라 잇지 않았다. 티켓이 명세가 정하지 않은 경로를 드는 일은 `ticket-cites-path-spec-did-not-assign`이 센다.
