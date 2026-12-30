# web-edit-hook-flags-server-comment: 웹 편집 훅이 화면 없는 서버 파일(`web/apps/portal/server/oidc.ts`)의 주석만 고친 편집에도 `sync-design-system` 확인을 알렸다

**상태:** 닫힘 (feature/08-logout-at-the-login-server-too, 2026-12-30, 같은 처방의 web-edit-hook-flags-server-code-again 에 합침. 반영은 그 항목에서 한다)
**어디로:** `tools/hook_web_edit_check.py`(화면 코드 경로 판정을 좁힌다), `tools/hook_payloads.toml`(발동하지 말아야 할 실제 입력), `tests/tools/`의 그 훅 시험
**승인:** 사용자 승인 2026-12-30, web-edit-hook-skips-server-code의 4회차, 일지 2026-12-30-0901-logout-at-the-login-server-too.md. ADR 불필요
