# sync-skill-lacks-cloud-artifact-tools: 디자인 시스템 스킬과 올리기 절차가 데스크톱 앱의 Artifact 도구(`read`, `list`, `publish`)만 적어, 그 도구가 없는 클라우드 세션은 이름과 인자가 다른 도구로 옮겨 따른다

**상태:** 열림
**어디로:** `.claude/skills/sync-design-system/SKILL.md`의 "확인" 2와 "보내기", `.claude/skills/sync-design-system/upload.md`의 5와 6: 클라우드 세션에서 쓰는 도구의 짝을 적는다. 더하는 문장이라 5회차 전에는 회차만 센다. 반영할 때 `publish_files`가 지금 판이 아닌 `base_version`을 거부하는지 임시 아티팩트로 먼저 본다
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-29-1237-upload-sends-token-copies.md. ADR 불필요 2회차 2026-12-29, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 3회차 2026-12-30, 일지 2026-12-29-2141-web-edit-readme-page-save.md. 4회차 2026-12-30, 일지 2026-12-30-1042-ai-notice-prefilled-for-new-site.md. 5회차 2026-12-30, 일지 2026-12-30-0901-logout-at-the-login-server-too.md. 6회차 2026-12-31, 일지 2026-12-31-0122-evals-menu-and-home-screen.md(`read_file`이 거절해 `read_shared_artifact`로 읽고 받은 글을 세션 기록에서 뽑았다). 7회차 2026-12-31, 일지 2026-12-31-0122-evals-menu-and-home-screen.md(봇 회차. 슬러그만 준 첫 `read_shared_artifact`가 파일 이름 수백 개를 컨텍스트에 실었다(개수는 세지 않았다)). 8회차 2026-12-31, 일지 2026-12-31-1206-login-notice-resends-the-question.md(`read_file`이 거절해 사용자에게 물었고 확인 없이 계속했다). 9회차와 10회차 2026-12-31, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md(한 브랜치의 두 세션이 각각 `read_shared_artifact`로 읽고 받은 글을 세션 기록에서 뽑았다. 둘째 세션은 156KB짜리 `sync-record.json`을 비롯한 파일 19개의 글이 컨텍스트에 그대로 실렸다). 11회차 2026-12-31, 일지 2026-12-31-0517-upload-and-read-evaluation-set-screen.md(제목을 알려고 슬러그만 준 `read_shared_artifact`가 파일 이름 수백 개를 컨텍스트에 실었다. 개수는 세지 않았다. 받은 파일 19개는 세션 기록에서 뽑는 스크립트를 다시 지었다). 12회차 2026-12-31, 일지 2026-12-31-0322-tildes-bare-links-and-masked-names.md.

2026-12-29에 이 짝으로 확인 넷과 올리기 한 번을 했다. 도구의 이름은 모두 `mcp__claude-artifacts__`로 시작한다.

- `read`는 `read_file`이다. 인자는 `slug`와 `paths`(한 번에 32개까지)다.
- `list`의 `scope: "files"`는 `list_files`다. 파일마다의 sha256도 나온다.
- `publish`는 `publish_files`다. 인자는 `slug`, `base_version`(보내기 직전의 확인이 본 판), `mode: "patch"`, `files`(`as`는 `project/…`, `path`는 절대 경로)이고, 지울 경로는 `remove`에 준다. `force`와 `overwrite_unread`는 없다. 그 확인 뒤에 다시 받은 판을 `base_version`에 주면 그사이 사람이 웹에서 저장한 것을 덮는다. 지금 판이 아닌 `base_version`을 거부하는지는 이 도구의 설명에 없고(같은 서버의 `publish_version`과 `edit_version`은 거부한다고 적는다) 겪지도 않았다.
