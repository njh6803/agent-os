# handoff-pull-fails-on-recreated-branch: 클라우드 세션을 이어 여는 지시문의 `git merge --ff-only`가, squash 병합 뒤 같은 이름으로 다시 쓴 브랜치에서 실패해 사용자에게 승인을 한 번 더 받았다

**상태:** 열림
**어디로:** `.claude/skills/next-session/directive.md` 5(클라우드의 당기는 문장): 병합한 브랜치의 뒤 작업(출시 PR, 일지 문서 PR)을 같은 브랜치 이름으로 잇지 않는 길. 갈라졌을 때 사용자에게 알리는 문장을 빼는 길은 확인 단계를 빼는 것이라 넘김이다
**승인:** 자체 승인 2026-12-31, 2회차, 일지 2026-12-30-2346-pin-doc-search-server-version.md. ADR 불필요

새 컨테이너의 로컬 브랜치가 #860 병합 전의 `3555067`에 있었고 원격은 `dev`의 squash 커밋 위에 새로 쌓여 있었다(다섯째 세션과 여섯째 세션, `git log`로 봤다). 여섯째 세션에서는 Stop 훅이 그 옛 커밋 셋을 푸시하라고 했다. 셋은 PR #860의 커밋 목록에 있었다(`gh api .../pulls/860/commits`). 컨테이너에 옛 브랜치가 남은 까닭은 읽지 못했다. squash 병합한 브랜치를 다시 쓴 데서 난 다른 증상은 [journal-path-missing-after-branch-merged](journal-path-missing-after-branch-merged.md)다.
