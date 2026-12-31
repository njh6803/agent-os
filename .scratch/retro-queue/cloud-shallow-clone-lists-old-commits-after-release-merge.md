# cloud-shallow-clone-lists-old-commits-after-release-merge: 클라우드 세션의 얕은 클론에서, `dev`에 출시 병합 커밋이 들어오자 `git log HEAD..origin/dev`가 이미 가진 옛 커밋까지 93KB를 냈다

**상태:** 열림
**어디로:** `tools/hook_session_web_deps.py`(세션 시작 때 이력을 마저 받을지. 시작 시간이 늘어나는 값과 함께 본다). 더하는 것이라 다섯 번째에 반영한다
**승인:** 자체 승인 2026-12-31, cloud-shallow-clone-misreads-release-condition의 2회차, 일지 2026-12-31-0122-evals-menu-and-home-screen.md. ADR 불필요

`git fetch --unshallow origin` 뒤에는 새 커밋 넷만 나왔다.
