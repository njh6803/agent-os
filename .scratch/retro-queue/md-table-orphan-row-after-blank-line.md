# md-table-orphan-row-after-blank-line: **표 아래 빈 줄 뒤에 붙인 행이 표 밖의 글이 되어도 표 검사가 통과한다**

**상태:** 열림
**어디로:** `tools/check_md_tables.py`(빈 줄로 끝난 표 바로 뒤의 `|`로 시작하는 줄을 잡는다. 다섯 번째이거나 손상이 한 번 났을 때)
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-28-1403-logout-ends-the-browser-login.md. ADR 불필요

`.scratch/portal-login/probes/README.md`에 더한 `logout_mutations.toml` 행이 빈 줄 뒤에 있어 GitHub에서 표 밖의 글로 보였다. 셀프 리뷰 두 축이 잡았다. 검사는 머리 행과 구분 행이 있는 꼴만 "표처럼 보이는데 표가 되지 않는 것"으로 본다(`tools/check_md_tables.py` 독스트링).
