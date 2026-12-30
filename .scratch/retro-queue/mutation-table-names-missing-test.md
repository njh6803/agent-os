# mutation-table-names-missing-test: 변이 표의 `-t`가 없는 시험 이름을 가리켰는데 `tools/mutate.py --check`가 알리지 않았고, 그 변이의 원문이 코드에서 바뀌고서야 드러났다

**상태:** 열림
**어디로:** `mutation-table-test-filter-stale-after-rename`의 처방 그대로다. 다섯 번째에 `tools/mutate.py`의 `--check`와 `--staged`가 러너의 사례 거르기 인자(vitest `-t`, pytest `-k`)의 이름 조각이 그 `tests` 파일 원문에 있는지 본다
**승인:** 자체 승인 2026-12-28, `mutation-table-test-filter-stale-after-rename`의 4회차(그 항목은 만료), 일지 2026-12-27-2118-login-cookies-and-token-answers.md. ADR 불필요 자체 승인 2026-12-29, 5회차, 일지 2026-12-29-1034-login-button-reaches-the-login-server.md. 자체 승인 2026-12-30, 6회차, 일지 2026-12-30-0339-tools-only-for-signed-in-people.md(`-k 등록부를_떠난다`와 `-k 덮는_끝까지만_거슬러_가고`가 고르는 시험이 없었다. 앞의 것은 원문을 고치며 돌리다 드러났다).

`.scratch/pilot-portal/probes/endpoints_mutations.toml`의 "토큰 끝점이 Origin 을 요구하면" 변이가 `-t "토큰 끝점은 Origin 을 보지 않는다"`를 골랐다. 그 이름의 시험은 portal-login 01의 기준 커밋 `5633fc89`에 이미 없었고 변이의 원문은 있었다(`git grep`으로 봤다).
