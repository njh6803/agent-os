# design-system-artifact-belongs-to-previous-account: 디자인 시스템 아티팩트가 지금 계정에서는 다른 조직의 것이라, 동기화 확인이 승인을 묻는 공유 읽기로만 되고 읽은 글이 컨텍스트에 그대로 실린다

**상태:** 닫힘 (feature/06-login-mode-sites-show-the-widget, 2026-12-30, 사용자가 그대로 두기로 정했다)
**어디로:** 사람 몫: 아티팩트를 지금 계정의 조직으로 옮기거나 새로 만들지 정한다. 새로 만들면 `.claude/skills/sync-design-system/SKILL.md`의 아티팩트 주소를 함께 고친다
**승인:** 자체 승인 2026-12-30, 1회차, 일지 2026-12-29-2131-login-mode-sites-show-the-widget.md. ADR 불필요

`read_file`이 "read it with read_shared_artifact"라며 거부했고, `read_shared_artifact`는 파일이 아니라 글로 돌려줘 세션 기록 파일에서 스크립트로 꺼내야 했다. 도구 이름의 짝을 적는 일은 `sync-skill-lacks-cloud-artifact-tools`가 따로 든다.

사용자 답 2026-12-30: "그대로 두기"(일지 2026-12-29-2131-login-mode-sites-show-the-widget.md).
