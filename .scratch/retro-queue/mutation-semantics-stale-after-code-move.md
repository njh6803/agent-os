# mutation-semantics-stale-after-code-move: **코드를 옮긴 PR이 그 코드를 가리키는 기존 변이 표의 변이를 돌려 보지 않아, 옮긴 자리에서 `ReferenceError`가 나는 변이가 원문 검사를 지나 PR 봇 리뷰까지 남았다**(portal-admin 15. 사이트 찾기를 로그인과 위젯 관리 서버 조회 뒤로 옮겨 `handler.ts`의 `site` 선언이 343행의 POST 검사보다 뒤인 364행이 되었다. `.scratch/pilot-portal/probes/endpoints_mutations.toml`의 17번 변이는 그 앞의 줄에서 `site`를 읽어, 읽은 대로라면 첫 POST부터 던진다. CodeRabbit이 첫 회차에 범위 밖 Minor로 짚었다)

**상태:** 열림
**어디로:** 대상 미정, 회차 감시. `tools/mutate.py --check`와 pre-commit의 `--staged`는 원문이 정확히 한 번 있는지만 보고 그 변이가 고른 단언에서 빨개지는지는 보지 못한다. 처방 후보는 코드를 옮기거나 선언 자리를 바꾼 PR이 그 파일을 원문으로 든 표의 변이를 번호로 돌려 보게 하는 지침 한 줄(`.claude/rules/probes.md`의 첫 항목 끝)이고, 더하는 것이라 5회차에 반영한다. 닫힌 `0437`(앞 PR이 썩힌 원문을 떠안은 일)·`0491`(`-t`가 가리키는 사례가 사라진 일)과 열린 `mutation-table-checked-late`(원문이 깨진 것을 늦게 안 일)는 모두 글자나 사례 이름이 어긋난 일이고, 이 항목은 글자는 맞는데 변이가 던지는 일이라 따로 센다
**승인:** 자체 승인 2026-12-19, 자체 승인 2026-12-22, 2회차, 일지 2026-12-18-2239-test-page-fetches-sites-from-widget-admin.md·2026-12-22-1936-tidy-recreatable-widget-runtime-and-admin-ui-storybook.md. ADR 불필요

PR 본문과 일지는 17번 변이를 따로 돌렸다고 적지 않았다. 이 세션이 돌린 것은 그 PR이 옮긴 변이(번호 19)와 새 표의 변이들이었다. 17번은 봇 지적 뒤 새로 지어 돌려 기대한 빨강과 표지 `/portal/sites/demo/token: expected 401 to be 403`을 봤다. 옛 17번을 돌려 보지는 않았고 `ReferenceError`가 났으리라는 것은 `handler.ts`의 선언 순서를 읽어 한 판단이다. 표지는 처음에 `gate`로 적었다가 돌려 보니 첫 실패가 `demo` 사이트라 고쳤다(`mutate.py`가 표지 없음을 그 자리에서 알렸으므로 따로 세지 않는다).
