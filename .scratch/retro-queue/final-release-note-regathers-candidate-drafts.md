# final-release-note-regathers-candidate-drafts: `docs/constitution/operations.md`의 "나간 원고를 고쳐도 다음 노트에 다시 실리지 않으므로"가 정식 판에서는 사실과 다르다

**상태:** 열림
**어디로:** `docs/constitution/operations.md` "문서 위치"의 기록 목록 가운데 나간 릴리스 노트 원고를 든 괄호. 정식 판은 예외라는 조건을 더하고 헌법 판을 올린다. 초안을 사용자에게 보여 승인을 받는다
**승인:** 사용자 승인 2026-12-27, 1회차(고침), 일지 2026-12-27-1640-portal-login-ticket-split.md. ADR이 필요한지는 고칠 때 본다(까닭은 ADR 0056의 이력이나 일지에 적는다)

`tools/release.py`의 `render_notes`는 정식 판의 노트를 지을 때 출시 후보를 앞 판으로 치지 않아, 후보마다 실린 원고를 처음부터 다시 모은다(코드를 읽었다). 그래서 후보로 나간 원고에 남은 낡은 문장은 정식 판의 노트에 다시 실린다. portal-login 티켓 09는 이것을 예외로 적고 앞 기능의 원고 두 문장을 고친다.
