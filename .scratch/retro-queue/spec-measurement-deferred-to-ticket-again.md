# spec-measurement-deferred-to-ticket-again: **0125의 4회차. ops-backup-upgrade 명세가 PostgreSQL 도구를 옮긴 이미지의 문턱 실행(`--only-fixed --fail-on critical`)을 재지 않고 도구를 옮기는 티켓에 넘겨, 셀프 리뷰 명세 축이 Major로 잡았다**

**상태:** 만료 2026-12-19 (ADR 0036)
**어디로:** `.claude/skills/to-spec/SKILL.md` 3단계(측정 규칙)의 걸음 후보: 명세를 다 쓴 뒤 셀프 리뷰 전에 측정을 넘기는 문장("티켓이 잰다", "첫 티켓", "CI에서 본다")을 찾아, 문장마다 지금 잴 수 없는 이유를 적거나 지금 잰다. 새 지침 문장이라 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-04, 0125의 4회차(0125는 38·61 가족의 3회차로 닫혔고, 38은 to-spec 3단계와 spec-reviewer 질문 1을 낸 항목이다), 일지 2026-12-04-0450-ops-backup-upgrade-spec.md. ADR 불필요

to-spec 3단계("새 결정을 낳을 수 있는 측정은 지금 잰다")와 spec-reviewer 질문 1이 이미 있는데도 명세가 측정을 넘겼다. 그 결과는 명세의 판정("걸리면 멈춰 묻는다")을 바꿀 수 있었고, 셀프 리뷰 뒤 이 PC에서 잴 수 있었다(`.scratch/ops-backup-upgrade/probes/restore_tools/probe.sh`의 5-3, 스크립트가 찍은 걸린 시간 680초). 재니 세 이미지 모두 고칠 수 있는 Critical이 0개여서 판정을 "노트 맨 위에 경고를 싣고 판은 낸다"로 고쳤다.
