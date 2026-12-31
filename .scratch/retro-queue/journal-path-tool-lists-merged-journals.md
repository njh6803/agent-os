# journal-path-tool-lists-merged-journals: 기준 브랜치를 합치고 커밋하기 전의 `tools/sibling_overlap.py --journal`이 합쳐 들어온 다른 브랜치의 일지를 이 브랜치의 일지로 찍는다

**상태:** 열림
**어디로:** `tools/sibling_overlap.py`의 `branch_journals`와 그 시험: 합치기를 커밋하기 전이면 합칠 머리가 들여온 일지를 뺀다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-29, 3회차(고침), 일지 2026-12-29-1034-login-button-reaches-the-login-server.md. ADR 불필요

만료한 `journal-path-tool-during-uncommitted-merge`의 3회차다. PR #821에 dev를 합치는 중에 도구가 `2026-12-29-1916-cloud-opens-next-session.md`를 냈다.

같은 함수의 반대 증상(이 브랜치의 일지를 못 찾는다)은 [journal-path-missing-after-branch-merged](journal-path-missing-after-branch-merged.md)다.
