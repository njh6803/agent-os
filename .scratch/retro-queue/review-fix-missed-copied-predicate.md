# review-fix-missed-copied-predicate: **리뷰 지적을 고치며 판정(창을 고르는 조건)을 도구 한 곳에서만 바꾸고, 같은 조건을 복사해 둔 진단 프로브 둘은 그대로 둬 PR 봇이 잡았다**(`open_session.ps1`의 창 판정에 주인 프로세스 이름을 더하고 `composer_menu_tree.ps1`·`composer_effort_labels.ps1`은 창 이름만 봤다. PR #748의 CodeRabbit Minor)

**상태:** 열림
**어디로:** `.claude/skills/code-review/SKILL.md` 6단계 1에 한 구절: 지적을 고치며 판정을 바꿨으면 같은 판정의 사본을 grep해 함께 옮긴다(다섯 번째 반복이거나 손상이 났을 때 더한다)
**승인:** 자체 승인 2026-12-22, 1회차, 일지 2026-12-22-1541-default-models-5-6.md. ADR 불필요 2회차 2026-12-31, 일지 2026-12-31-1156-link-search-token.md(명세의 401 안내가 두 곳인데 지적을 고치며 한 곳만 바꿔 셀프 리뷰가 잡았다).

셀프 리뷰 표준 축이 그 사본을 판단 항목으로 이미 짚었고 "프로브는 혼자 도는 스크립트라 둔다"고 남겼다. 그 뒤 PR 직전 리뷰의 지적으로 조건을 바꾸면서 남긴 사본을 다시 보지 않았다.
