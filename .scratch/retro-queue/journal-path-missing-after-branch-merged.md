# journal-path-missing-after-branch-merged: 이 브랜치의 일지가 squash 병합으로 `dev`에 든 뒤 같은 브랜치에서 이어 쓰면 `tools/sibling_overlap.py --journal`이 "이 브랜치가 더한 일지가 없다"를 낸다

**상태:** 열림
**어디로:** `tools/sibling_overlap.py`의 `branch_journals`와 그 시험: 더한 일지가 없으면 merge-base 뒤에 이 브랜치가 고친 일지를 찍는다. 고침이라 사건 하나로 반영한다
**승인:** 자체 승인 2026-12-31, 1회차(고침), 일지 2026-12-30-2346-pin-doc-search-server-version.md. ADR 불필요

`release.md` "판 내기를 기다린다"의 이어받기와 `retro` 2단계가 이 명령으로 일지를 찾는다. 이번에는 지시문이 일지 경로를 들고 있어 그 경로를 썼다. 같은 함수의 반대 증상(다른 브랜치의 일지를 찍는다)은 [journal-path-tool-lists-merged-journals](journal-path-tool-lists-merged-journals.md)다.
