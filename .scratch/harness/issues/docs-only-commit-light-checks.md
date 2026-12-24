# docs-only-commit-light-checks: 문서만 바꾼 커밋은 문서를 읽는 시험만 돌리고, 전체 시험은 CI에 맡긴다

**What to build:** 지금은 일지 한 줄만 고쳐 커밋해도 파이썬 시험 전부와 화면 시험 전부가 돌아 보통 15분을 기다린다. 이 티켓이 끝나면 문서만 바꾼 커밋은 문서 때문에 실패할 수 있는 시험만 돌리고 몇 분 안에 끝난다. 코드를 하나라도 바꾼 커밋은 지금처럼 전부 돌린다. 전체 시험은 PR마다 CI가 돌리고, 빨가면 병합이 막힌다.

결정과 까닭은 ADR 0035의 이력 2026-12-24 "문서만 바꾼 커밋은 문서를 읽는 시험만 돌린다"가 원천이다. 사용자가 2026-12-24에 승인했다.

구현은 다섯 단계다.

1. **가장 느린 시험 하나를 먼저 줄인다.** `tests/tools/test_check_quotes.py`의 `test_이_저장소_전체를_돌려도_끝난다`는 홀로 돌려도 497초였다(손으로 봤다, 다른 세션이 함께 돌던 PC). 문서 2243개의 인용 14954개를 저장소의 글 전체와 견주는데, 견준 결과는 단언하지 않는다. 문서를 모두 읽고 인용을 뽑는 데까지는 전체로 보고, 견주기는 문서 몇 개로 줄인다. 지금의 단언 셋(대상이 비지 않았다, `/.claude/skills/` 아래의 파일이 빠졌다, 대상을 모두 읽었다)은 그대로 남긴다. 견주기를 빼니 같은 단언이 8.1초에 끝났고, 문서 61개만 견주니 18.7초였다(손으로 봤다, 커밋하지 않은 스크래치 스크립트). 코드를 바꾼 커밋과 CI도 함께 빨라진다.
2. **문서만 바꾼 커밋인지 가린다.** pre-commit이 러너를 `--commit`을 붙여 부르면(`uv run python tools/run_checks.py --commit`), 러너가 커밋에 들 파일(색인과 `HEAD`의 차이, 이름 바꾸기는 지움과 더함 둘로)을 본다. 모두 아래 셋 가운데 하나면 줄인 검사를 돌린다. 하나라도 벗어나거나, 바뀐 파일이 없거나, git이 답하지 못하면 전부 돌린다.
   - `docs/` 아래의 `.md`
   - `.scratch/` 아래의 `.md`
   - 저장소 루트의 `.md`
3. **줄인 검사.** pytest는 `repo_docs` 마커가 붙은 시험만 지금처럼 나눠 돌리고, `web-verify`는 돌리지 않는다. 나머지 검사는 그대로다.
   - 명령줄의 `-m`은 `pyproject.toml`의 `addopts`에 있는 `-m`을 덮어쓴다. 그래서 LLM 마커 넷을 빼는 조건을 함께 적는다(`-m "repo_docs and not llm and not llm_widget and not llm_portal and not llm_local"`).
   - 줄였으면 러너가 첫 줄에 그 사실과 까닭을 찍는다. 돌리지 않은 `web-verify`는 `Passed`로도 `Skipped`로도 찍지 않고 `Deferred to CI`로 찍는다. `CLAUDE.md`에서 `Skipped`는 손으로 쳐야 하는 검사를 뜻한다.
   - `repo_docs`가 붙을 시험에는 데이터베이스를 쓰는 것이 없으므로(두 목록 157개를 코드로 봤다) 테스트 컨테이너를 띄우지 않는다.
4. **시험에 마커를 붙인다.** 문서를 읽는 시험에 `repo_docs`를 붙인다.
   - 출발 목록은 `.scratch/harness/probes/docs_only_commit/result.json`에서 `md 나 폴더를 열었다`가 참인 38개다. 프로브가 고르지 않은 시험이 있어 하한이고, 이미 아는 빠진 것이 하나 있다(`tests/tools/test_hook_prompt_directive.py`의 `test_알림의_규약_낱말은_원천_문서에_있다`가 `docs/agents/issue-tracker.md`를 읽는다). 나머지는 5단계의 장치를 켜고 전체를 한 번 돌려 찾는다.
   - 다른 프로그램을 띄워 이 저장소의 문서를 읽게 하는 시험과 문서가 있는지만 묻는 시험은 장치가 보지 못하므로 코드를 읽어 고른다. 앞의 것의 후보는 같은 파일의 `저장소에서 자식만 띄운 시험` 119개다. 고른 시험과 고른 까닭을 이 티켓의 Comments에 적는다.
5. **빠뜨리면 시험이 실패하게 한다.** 시험이 도는 동안 이 저장소의 문서(위 셋)를 열거나 `docs/`·`.scratch/` 아래 폴더의 목록을 보는지 지켜보고(`sys.addaudithook`), 마커 없이 그러면 그 시험을 실패시키며 붙일 마커를 알려 준다. 그래서 새 시험이 마커를 빠뜨리면 코드를 바꾼 그 커밋이나 CI에서 바로 드러난다. 지을 때 걸릴 자리는 넷이다.
   - **뿌리.** 저장소의 자리는 `tests/conftest.py`의 `CHECKOUT`으로 정한다. `tests/test_conftest.py`가 그 파일을 임시 폴더에 옮겨 돌리므로, 파일의 위치로 정하면 어긋난다.
   - **루트의 목록.** 저장소 루트의 목록을 보는 것은 세지 않는다. 파이썬이 모듈을 가져오기만 해도 루트의 목록을 봐서 거짓 빨강이 난다. 루트에서는 `.md`를 연 것만 센다.
   - **한 번만 달기.** 감사 훅은 한 번 달면 뗄 수 없다. `tests/test_conftest.py`는 `conftest.py`의 본문을 같은 프로세스에서 여러 번 실행하므로, 훅을 다는 코드는 `tools/` 아래의 모듈에 두어 프로세스마다 한 번만 달고, 안에서 도는 pytest가 바깥의 "지금 도는 시험"을 덮지 않게 한다.
   - **시험 밖에서 읽는 것.** 시험 파일을 모을 때(모듈 맨 위) 연 문서는 그 파일의 시험 모두가 읽은 것으로 본다. 여럿이 함께 쓰는 픽스처나 캐시가 읽은 문서는 먼저 돈 시험에만 달리므로 못 보는 것에 적는다.

손으로 치는 `uv run python tools/run_checks.py`(`--commit` 없이)는 지금처럼 늘 전부 돌린다.

같은 PR에서 함께 고치는 글과 시험:

- `docs/constitution/operations.md` 가드레일 절. "로컬 pre-commit 훅이 커밋마다 … 를 돈다"고 검사를 늘어놓은 문장과 "파이썬 파일이 안 바뀐 커밋에서도 pyright·import-linter·pytest는 돌고, web 파일이 안 바뀐 커밋에서도 web verify는 돈다" 문장, 그리고 헌법 판
- `CLAUDE.md` 검증 명령 절. "pre-commit도 그 다섯의 명령을 돌린다"와 "그 다섯은 그 커밋의 pre-commit 결과로 갈음한다". 문서만 바꾼 커밋에서는 줄인 검사가 갈음하고 전체는 CI가 판정하며, `Deferred to CI`로 찍힌 검사는 손으로 치지 않는다고 적는다
- `.claude/skills/code-review/SKILL.md` 6단계 5의 "pre-commit이 같은 명령을 돌린다"
- `.github/PULL_REQUEST_TEMPLATE.md` 체크리스트의 주석. `Deferred to CI`인 검사는 비워 두고 CI가 돈다고 적는다
- `.pre-commit-config.yaml`의 `parallel-checks` 항목과 주석, `tools/run_checks.py`의 독스트링, `.claude/rules/tests.md`의 마커 줄, `pyproject.toml`의 마커 표
- `tests/tools/test_run_checks.py`의 `test_이_저장소의_pre_commit_은_러너의_검사를_따로_등록하지_않는다`. pre-commit이 부르는 명령을 글자 그대로 단언해, `--commit`을 붙이면 빨개진다

하지 않는 것: CI 워크플로, 코드를 바꾼 커밋에서 도는 검사의 종류, 검사 순서(대기열 `precommit-cheap-checks-after-slow`), 메모리 부족(대기열 `run-checks-out-of-memory-with-parallel-sessions`)은 건드리지 않는다. 전체를 돌리지 않은 코드 위에 얹힌 문서 커밋(기준 브랜치를 충돌 없이 합친 뒤, `SKIP` 뒤)을 따로 가려내지도 않는다. ADR이 대가로 받아들였다.

**대기열:** docs-only-commit-precommit-slow-again

**Status:** in-progress

## 수용 기준

- [x] 사용자가 ADR 0035의 이력 초안을 승인했고, 그 이력에서 "초안이다" 줄을 지웠다
- [x] 줄인 `test_이_저장소_전체를_돌려도_끝난다`가 지금의 단언 셋을 그대로 하고, 견주기도 한 번 이상 하며, 홀로 돌려 1분 안에 끝난다
- [ ] 일지 한 파일만 바꾼 커밋에서 러너가 줄였다고 찍고, `repo_docs` 시험만 돌리며, `web-verify`를 `Deferred to CI`로 찍는다. 걸린 시간을 한 번 재어 결과에 적는다
- [x] 다음은 모두 전부 돌린다: 코드 한 파일과 문서를 함께 바꾼 커밋, 문서를 위의 세 자리 밖으로 옮긴 커밋, `.scratch/` 아래의 `.md`가 아닌 파일을 바꾼 커밋, 기준 브랜치를 합치다 충돌을 풀고 친 커밋(코드가 들어온 것), 바뀐 파일이 없을 때, git이 답하지 못할 때
- [x] `--commit` 없이 친 러너는 문서만 바뀐 상태에서도 전부 돌린다
- [ ] 문서가 망가진 커밋을 줄인 검사가 막는다. 규칙에 어긋난 일지 이름, 이력 제목과 맞지 않는 ADR 포인터, 라벨 줄이 빠진 대기열 항목을 하나씩 넣어 빨강을 본다
- [x] 문서를 여는 시험에서 마커를 떼면 전체 실행이 그 시험을 실패시키고, 실패 글이 붙일 마커를 말한다. 시험 파일의 맨 위에서 문서를 읽는 경우도 같다
- [x] 전체 시험을 한 번 돌려 마커 없이 문서를 여는 시험이 0개다
- [x] 자식 프로세스로 문서를 읽는 시험을 119개에서 고른 결과와 까닭이 Comments에 있다
- [x] 장치를 켜기 전과 켠 뒤의 전체 시험 시간을 같은 조건에서 한 번씩 재어 ADR 이력의 "구현이 잰다" 자리에 적는다
- [x] 살아 있는 문서에 "문서만 바꾼 커밋에서도 전부 돈다"는 옛 설명이 남지 않았다
- [x] 대기열 항목 `docs-only-commit-precommit-slow-again`의 `어디로`를 남은 일(코드를 바꾼 커밋의 pytest 시간)로 고친다
- [ ] 검증 명령이 모두 초록이다

## Comments

### 장치가 못 보는 시험을 고른 결과 (2026-12-24)

프로브가 낸 "저장소에서 자식만 띄운 시험" 119개와, 문서 경로를 저장소의 뿌리와 함께 쓰면서 마커가 없는 시험을 코드로 읽었다.

- **마커를 붙인 것 둘.** `tests/tools/test_check_quotes.py`의 `test_CLI_진입점이_알려진_빨강을_출력한다`와 `test_CLI_는_경고가_없어도_본_인용_수를_출력한다`다. 판정할 파일은 임시 폴더에 있지만, 자식으로 띄운 `tools/check_quotes.py`가 원문을 찾으려고 이 저장소의 글 전체를 읽는다.
- **붙이지 않은 것.** 나머지 CLI 시험은 임시 폴더의 파일이나 임시 저장소를 인자로 받는다. 훅을 자식으로 띄우는 시험(`tests/tools/test_hook_report.py`)의 문서 경로는 훅에 넣는 입력 글이다. `tests/tools/test_open_session.py`가 읽는 스킬 파일은 문서 셋에 들지 않는다. `tests/tools/test_rewrap_comments.py`가 띄우는 git은 `.py`의 목록만 묻는다.
- **문서가 있는지만 묻는 시험 둘에 붙였다.** `tests/test_retro_queue_names.py`의 `test_옛_대기열_파일이_없다`와 `tests/tools/test_hook_web_edit_check.py`의 `test_티켓_폴더는_이_기능의_것이다`다. 처음에는 찾지 못했다고 적었고 셀프 리뷰 두 축이 찾았다. 그 뒤 `tests/`에서 `exists`·`is_file`·`is_dir`·`stat`을 부르는 줄을 모두 grep해 읽었고 더 나오지 않았다.
- **장치가 볼 수 있는데 빠졌던 것 셋에도 붙였다.** `tests/tools/`의 `test_hook_journal_evidence.py`, `test_hook_probe_citing_doc.py`, `test_hook_probe_conclusion.py`에 있는 `test_알림이_가리키는_절이_그_문서에_있다`다. 문서의 경로를 알림 글에서 뽑아 grep에 걸리지 않았다.
