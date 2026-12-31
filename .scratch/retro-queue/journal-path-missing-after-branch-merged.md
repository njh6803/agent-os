# journal-path-missing-after-branch-merged: 이 브랜치의 일지가 squash 병합으로 `dev`에 들고 브랜치가 그 squash 커밋을 품은 뒤 같은 브랜치에서 이어 쓰면 `tools/sibling_overlap.py --journal`이 "이 브랜치가 더한 일지가 없다"를 낸다

**상태:** 열림
**어디로:** `.claude/skills/next-session/`: 병합한 브랜치를 다시 쓰지 않고 새 브랜치에서 잇는 길. [handoff-pull-fails-on-recreated-branch](handoff-pull-fails-on-recreated-branch.md)와 함께 다섯 번째에 반영한다. `branch_journals`가 고친 일지까지 찍게 하는 길은 ADR 0045가 정한 "이 브랜치의 일지"를 바꾸므로 넘김이다
**승인:** 자체 승인 2026-12-31, 1회차, 일지 2026-12-30-2346-pin-doc-search-server-version.md. ADR 불필요

`release.md` "판 내기를 기다린다"의 이어받기와 `retro` 2단계가 이 명령으로 일지를 찾는다. 이번에는 지시문이 일지 경로를 들고 있어 그 경로를 썼다. `branch_journals`의 독스트링은 이 증상을 못 보는 것으로 이미 적고 명세 "최신 일지를 찾는 법"을 든다. 그 명세(`.scratch/retro-queue-per-item/spec.md`)는 병합 뒤에 이어 갈 때 새 브랜치를 딴다고 적었다. 같은 함수의 반대 증상(다른 브랜치의 일지를 찍는다)은 [journal-path-tool-lists-merged-journals](journal-path-tool-lists-merged-journals.md)다.
