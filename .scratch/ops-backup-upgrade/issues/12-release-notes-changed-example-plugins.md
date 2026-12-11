# 12: 릴리스 노트의 '바뀐 예시 플러그인' 절

**What to build:** 판을 올리는 운영자가 릴리스 노트를 열면 "올릴 때 할 일" 다음, "새 기능" 앞에 절 "바뀐 예시 플러그인"이 있고, 지난 판 뒤로 새로 생기거나 바뀌거나 없어진 예시 플러그인이 `- agents/calc: 바뀜`처럼 한 줄씩 보인다. 판을 올려도 플러그인 볼륨은 그대로라 새 판의 예시 플러그인이 스스로 들어오지 않으므로, 운영자는 이 목록을 보고 필요한 것만 받는다(배포 안내의 받는 명령은 15가 적는다). 판 내기 도구가 git에서 지어 싣고, 사람이 쓰는 원고는 없다.

다른 티켓에 기대지 않아 바로 시작할 수 있다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "예시 플러그인과 릴리스 노트"(노트의 자리, 가름, 플러그인 폴더 밖의 파일, 첫 판, 노트 검사)와 Testing Decisions 6의 릴리스 노트 몫이다. 결정은 ADR 0068 결정 "예시 플러그인", ADR 0056 이력 2026-12-01이다.

**Blocked by:** None (can start immediately)

**Status:** done

### 노트

- [x] `tools/release.py`의 `render_notes`가 "올릴 때 할 일" 다음, "새 기능" 앞에 절 "바뀐 예시 플러그인"을 둔다
- [x] 지난 판의 태그(`render_notes`가 고르는 `since`)와 이번 판의 커밋 사이에 `plugins/<종류>/<이름>/` 아래의 파일이 바뀐 플러그인을 하나로 센다. 종류는 `agents`, `mcp`, `skills`, `models`다. 지난 판에 그 폴더가 없었으면 "새로 생김", 이번 판에 없으면 "없어짐", 둘 다 있으면 "바뀜"이다. 무엇이 달라졌는지는 싣지 않는다
- [x] `plugins/rules.toml`이 바뀌었으면 `- rules.toml: 바뀜` 한 줄을 같은 절에 싣는다. `plugins/README.md`와 `.gitkeep`은 싣지 않는다
- [x] 지난 판이 없거나(첫 판) 바뀐 것이 없으면 이 절을 싣지 않는다
- [x] 노트 검사(`tools/check_notes.py`)가 볼 짝은 늘리지 않는다

### 문서

- [x] `docs/constitution/operations.md`의 릴리스 노트 절에 이 절의 자리와 줄의 꼴을 적는다(명세 "예시 플러그인과 릴리스 노트"의 끝 글머리)

### 시험(명세 Testing Decisions 6의 릴리스 노트 몫)

- [x] `render_notes`가 임시 저장소의 태그 둘 사이에서 새로 생김, 바뀜, 없어짐, `rules.toml`을 가려 절에 싣고, 바뀐 것이 없으면 절을 싣지 않는다(선례 `tests/tools/`의 `release.py` 시험)
- [x] 첫 판에는 절이 없다

### 검증

- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [x] `tools/release.py`를 고쳤으므로 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`)를 로컬에서 친다(Docker와 빈 80·443·3000·8443 포트가 든다)

단독 배포 e2e는 28개 가운데 27개가 통과했고 `deployment.e2e.ts:96`(위젯 테스트 페이지가 프록시 뒤에서 그려진다)이 `401 https://localhost/portal/sites/preview/token`으로 실패했다. `tools/release.py`를 기준 커밋(`134aa26df`)의 것으로 되돌려도 같은 자리에서 같은 대로 실패해, 이 티켓의 변경과 무관한 `dev`의 기존 실패다(2026-12-05 손으로 두 번 쳐 봤다).
