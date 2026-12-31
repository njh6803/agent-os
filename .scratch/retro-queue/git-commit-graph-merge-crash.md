# git-commit-graph-merge-crash: **병합 커밋을 만드는 `git commit`이 훅을 모두 통과한 뒤 git 2.32의 `BUG: commit-reach.c:83: bad generation skip`으로 죽어 커밋이 만들어지지 않았다**(같은 부모의 `git merge-base --independent`와 `git commit-graph verify`는 죽지 않아 원인을 가리지 못했다)

**상태:** 만료 2026-12-31 (ADR 0036)
**어디로:** `CLAUDE.md` 환경 함정에 한 줄: 병합 커밋이 `commit-reach.c` BUG로 죽으면 훅은 이미 통과한 것이니 스테이지된 트리를 `git write-tree`, `git commit-tree -p <HEAD> -p <MERGE_HEAD>`, `git merge --quit`, `git reset --soft`로 커밋한다. 같은 실수가 쌓이면 훅이 그 문구를 보고 순서를 알리는 길도 본다
**승인:** 자체 승인 2026-12-16, 1회차, 일지 2026-12-15-2215-test-page-operator-door.md

이 세션(`feature/13-test-page-operator-door`)에서 `origin/dev`(#726)를 병합한 커밋을 `git commit -F`로 만들다 두 번 같은 오류로 죽었다. pre-commit은 두 번 모두 `Passed`였고(1237.84초, 이어 17~20분) 죽은 곳은 `commit-msg` 훅 뒤 git 안이다. 병합 뒤 `git merge --quit`로 병합 상태를 지우고 `git reset --soft`로 브랜치를 옮겨 커밋을 만들었다. 더하는 것이라 다섯 번째 반복이거나 손상이 한 번 났을 때 반영한다(작업은 잃지 않았다). 원인(커밋 그래프의 세대 번호와 새 커밋이 섞인 것으로 보이나 가르지 못했다)은 어림이다.
