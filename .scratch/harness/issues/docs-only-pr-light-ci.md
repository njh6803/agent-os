# docs-only-pr-light-ci: dev로 가는 문서만의 PR은 CI도 문서를 읽는 시험만 돌린다

**What to build:** 지금은 문서만 바꾼 PR도 CI를 약 23분 기다린다. 가장 긴 것은 `python` 잡의 전체 pytest다. 이 티켓이 끝나면 dev로 가는 문서만의 PR은 문서를 읽는 시험만 돌고 화면 시험과 사진 비교를 건너뛴다. 전체는 병합 뒤 dev 푸시의 CI가 본다.

결정과 까닭은 ADR 0035의 이력 2026-12-25 "dev로 가는 문서만의 PR은 CI도 문서를 읽는 시험만 돌린다"가 원천이다. 그 이력은 사용자의 승인을 받기 전에는 구현하지 않는다(일지 2026-12-25-1303-docs-only-pr-light-ci.md).

**대기열:** 없음

**Status:** in-progress

**고치지 않은 것:** `pr-title.yml` 머리의 "무거운 잡 아홉"은 코드가 든 PR에서 여전히 참이라 두었다

## 수용 기준

- [x] ADR 0035의 이력 초안을 사용자가 승인했다
- [ ] base가 dev이고 병합 기준점부터 PR 머리까지 바뀐 파일(이름을 바꾼 파일은 옛 경로와 새 경로 모두)이 모두 문서인 PR만 좁힌다. 판정하지 못하거나 바뀐 파일이 없으면 전부 돈다. 판정은 시험이 있는 도구가 하고 문서의 범위는 `tools/repo_docs.py`의 `is_document`를 다시 쓴다
- [ ] 좁힌 PR에서 `python` 잡은 pytest만 `repo_docs` 마커로 좁히고, `web`·`e2e` 넷·`visual`은 까닭 한 줄을 남기고 성공으로 끝난다
- [ ] `verify`가 새 판정 잡을 `needs`에 넣고, 판정 잡이 실패하면 빨갛다
- [ ] 필수 검사의 판정을 바꾸므로 `docs/constitution/operations.md`의 규약대로 draft PR에서 실제 실행으로 본다. 판정을 좁힘으로 강제한 실험 커밋으로 건너뛰는 모양과 `verify` 초록을, 판정 잡을 일부러 실패시킨 실험 커밋으로 `verify` 빨강을 보고, `gh run rerun --failed`로 다시 돌려 본 뒤 되돌린다
- [ ] 구현 PR(코드를 바꾼 PR)의 CI가 전체로 도는 것을 보고 걸린 시간을 일지에 적는다
- [ ] 아래 글이 결정과 어긋나지 않는다. `CLAUDE.md` 검증 명령 절, `docs/constitution/operations.md`의 CI 설명·`verify`의 잡 수·경로 필터 문장(헌법 버전 포함), `docs/constitution/tech.md`의 잡 수, `.github/workflows/ci.yml` 머리 주석, `.github/workflows/pr-title.yml`의 잡 수 주석, `.github/PULL_REQUEST_TEMPLATE.md` 체크리스트 주석, `tools/run_checks.py`·`tools/repo_docs.py`·`tests/repo_docs_watch.py` 독스트링, `.claude/rules/tests.md`의 마커 설명, `pyproject.toml`의 `repo_docs` 마커 설명, `.claude/skills/implement/SKILL.md`, `.claude/skills/next-session/merge.md`("dev의 티켓 PR은 모두 dev의 CI를 지났고", 잡 수, base를 바꿨으면 커밋을 하나 더 푸시한다는 절차)
- [ ] 검증 명령이 모두 초록이다

문서만 바꾼 첫 실제 PR은 병합 뒤에 나온다. 그 PR을 여는 세션이 좁힌 모양과 걸린 시간을 일지에 적는다. 이 확인은 이 티켓을 닫는 조건이 아니다.
