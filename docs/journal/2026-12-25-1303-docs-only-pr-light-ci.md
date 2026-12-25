# 2026-12-25 문서만 바꾼 PR의 CI를 줄이는 결정 초안 (harness docs-only-pr-light-ci)

## 사용자 프롬프트

"그 PR이 병합되면 이 저장소에도 3번을 적용하고, 4번은 승인받을 결정 문서 초안까지 만들까요?"에 대한 답이다. 4번이 이 일이다.

> 사용자: 병합 뒤 진행

셀프 리뷰를 반영한 초안을 보고 답했다.

> 사용자: 승인

## 이 세션의 제목

`chore/docs-only-pr-light-ci`

## 한 일

- PR 776(3번)을 병합한 세션에서 이어, `origin/dev`에서 브랜치를 땄다. 주 체크아웃 미갱신: 루트는 dev
- 티켓 `.scratch/harness/issues/docs-only-pr-light-ci.md`를 만들었다
- ADR 0035에 이력 2026-12-25 "dev로 가는 문서만의 PR은 CI도 문서를 읽는 시험만 돌린다" 초안을 쓰고, ADR 0043 본문 "CI 분담"에 바뀜 표시를 달았다. 구현(`ci.yml` 등)은 하지 않았다

## 잰 것

- 문서만 바꾼 PR의 CI 한 번(실행 51512070494, `docs/answer-eval-tickets`, 2026-12-24): `python` 23.2분(그 가운데 pytest 단계 1,301초, 나머지 단계 약 1.5분), `visual` 15.4분, `web` 4.3분, `e2e-widget` 3.0분, `e2e-widget-admin` 2.3분, `e2e` 2.1분, `e2e-portal` 2.0분. `gh run view --json jobs`의 단계 시각을 스크래치 스크립트로 읽었다
- 문서를 읽는 시험: `uv run pytest -q -m repo_docs`가 53개 통과, 77.7초(이 PC, 한 프로세스, 다른 세션이 함께 돌았을 수 있다). CI 러너에서 줄인 모양은 돌려 보지 않았다
- 리뷰 봇 claude-review의 최근 성공 40번은 47초~102초였다(`gh run list --workflow claude-code-review.yml`의 시각을 손으로 읽었다). CodeRabbit이 리뷰하는 데 걸리는 시간은 재지 않았다

## 판단

- 줄여야 할 것은 `python` 잡이다. 잡이 나란히 돌아 화면 시험만 건너뛰어서는 PR이 기다리는 시간이 그대로다
- rag-engine(PR 266)은 CI에서 돌릴 문서 시험을 목록으로 적는다. 여기는 마커 없이 문서를 연 시험을 전체 실행이 실패시키는 장치가 있어 `repo_docs` 마커를 그대로 쓰고 목록을 두지 않는다
- `docs/constitution/operations.md`의 "CI에 경로 필터를 걸게 되면 미매칭은 skip이 아니라 실패로 만든다"(2026-09-20 첫날 커밋 `f9682ef9`)가 이 결정과 부딪힌다. 초안이 그 문장을 고치는 것까지 승인받는다

## 인계 (첫 세션, 셀프 리뷰 직전)

세션 제목은 `chore/docs-only-pr-light-ci`였다. 컨텍스트가 문턱을 넘은 채 셀프 리뷰 직전에 와서 넘긴다. 초안은 아직 셀프 리뷰를 받지 않았고 사용자에게 보이지도 않았다. 번복하거나 고친 것은 없다.

open-session을 부른다 2026-12-25T04:10:44Z

## 셀프 리뷰 (둘째 세션, 고정점 e25ef170)

본 범위: base `e25ef170`, 바뀐 파일 2개, 커밋 0개, 미추적 2개. 표준 축(sonnet·high)은 Major 3개, 명세 축은 Major 4개를 냈다. Critical은 없다.

고친 것:

- dev 푸시의 CI 결과를 읽는 곳이 없다고 적은 것은 틀렸다. 아침 보고(`tools/morning_sources.py`의 `ci_runs`)가 dev의 최근 CI 열 번을 읽는다. 지켜보는 절차가 없다는 말로 고쳤다
- `repo_docs` 마커 장치가 모든 문서 시험을 막는다는 단정을 "주로"로 낮추고, 못 보는 시험을 대가에 적었다
- 대가에 "그 빨강을 문서로 고치는 PR의 초록은 고쳤다는 뜻이 아니다"를 더했다
- 고르지 않은 것에 CI의 pytest도 프로세스를 나눠 돌리는 안을 더했다
- "1.5분"은 나열한 검사의 합(53초)이 아니라 준비 단계까지 합친 88초였다. "60개 가운데 21개"는 기점이 없어 `e25ef170`에서 다시 세어 19개로 적었다. "저장소 첫날(2026-09-20)"은 틀렸다(첫 커밋 `7aca1dcf`는 2026-09-19). 앞 세션의 이 일지 "판단" 절의 "첫날"도 같은 이유로 틀렸다
- 처음 나오는 말(필수 검사, 마커, 판정 잡, 병합 기준점, 경로 필터, `paths-ignore`)에 풀이를 붙이고 승인 뒤 PR 화면의 모습을 적었다
- ADR 0043의 "치르는 값" 문장에도 바뀜 포인터를 달았다
- 티켓: `**대기열:** 없음`, 빨강을 실제 실행으로 보는 수용 기준, 고칠 글 목록을 채웠다. "문서만 바꾼 실제 PR"은 병합 전에 채울 수 없어 닫는 조건에서 뺐다

남긴 것:

- 새 따옴표 문장 경고(Nit)는 다시 돌린 `check_quotes.py`에서 나오지 않았다
- base를 바꾼 PR에 좁힌 초록이 남는 것은 장치를 더하지 않고 대가로 둔다. dev로 연 PR의 base를 main으로 바꾸는 일은 드물다고 본다(어림)

다시 돌린 것: `check_adr_pointers.py`, `check_quotes.py`, `check_md_tables.py`가 통과했다. 커밋하지 않았으므로 전체 시험은 돌리지 않았다.

PR 직전 리뷰에 밀 주장(반영하며 새로 쓴 사실 문장, 원문은 ADR 0035 이력 2026-12-25):

- 실행 51512070494의 `python` 잡에서 시험을 뺀 몫이 88초이고, 그 가운데 나열한 검사의 합이 53초다
- `e25ef170`부터 첫 부모로 거슬러 오른 커밋 60개 가운데 19개가 문서만 바꿨다
- `ci.yml`은 PR의 base만 바꿔서는 다시 돌지 않는다
- 아침 보고가 dev의 최근 CI 열 번 가운데 실패 수를 세고, `merge.md`는 main의 CI만 읽는다

## 구현 (승인 뒤)

- 판정 도구 `tools/ci_scope.py`와 시험 `tests/tools/test_ci_scope.py`를 더했다. `-m`에 넘기는 식 `DOCUMENT_TESTS`는 러너와 함께 쓰도록 `tools/repo_docs.py`로 옮겼다
- `ci.yml`에 `scope` 잡을 더하고, `python` 잡의 pytest만 좁히고, `web`·e2e 넷·`visual`은 모든 단계에 조건을 붙였다. `verify`의 `needs`에 `scope`를 넣었다. 단계마다 조건을 붙이는 편집은 일회용 스크립트로 했다
- rag-engine의 본보기 도구는 `gh api`가 404라 읽지 못했고, 로컬 `C:\project\rag-engine`에도 그 파일이 없어 새로 설계했다
- 커밋이 없는 상태에서 `origin/dev`를 `07f0ba46`까지 앞당겨 맞췄다(겹친 파일은 고치기 전이었다)
- 헌법 판을 3.3.0에서 3.4.0으로 올렸다. 까닭은 `operations.md`의 "CI에 경로 필터를 걸게 되면 미매칭은 skip이 아니라 실패로 만든다"를 바꾸고 CI의 줄인 실행을 더한 것이다(ADR 0035 이력)
- `pr-title.yml`의 "무거운 잡 아홉이 다시 돈다"는 코드가 든 PR에서 여전히 참이라 두었다. `KICKOFF.md`와 `kickoff/pitfalls.md`의 경로 필터 조언은 새 프로젝트용 일반 조언이라 두었다

## 셀프 리뷰 (구현, 고정점 07f0ba46)

범위는 base `07f0ba46`, 커밋 0개, 고친 파일 스물 남짓과 미추적 파일 넷이다. 표준 축(sonnet·high)은 Critical 0·Major 1·Minor 5·Nit 2, 명세 축은 Critical 0·Major 1·Minor 4·Nit 2를 냈다.

고친 것:
- (명세 Major) `tools/repo_docs.py`로 식을 옮기고 `ci.yml`에 `needs: scope`를 넣으면서 변이 표 둘(`docs_only_commit_mutations.toml`, `database_tests_mutations.toml`)의 원문이 깨졌다. 둘 다 고치고 `tools/mutate.py --staged`가 문제 0인 것을 봤다
- (표준 Major, 명세 Minor) base를 dev에서 main으로 바꾼 PR을 막는 절차가 워크트리 병합 길에만 있었다. `pr-merge` 2단계에도 넣고, 두 곳 모두 이어받은 세션이 알아볼 수 있게 "base가 main인데 `llm`이 `skipping`"이라는 판별로 바꿨다(`llm` 잡의 `if`는 main push와 base가 main인 PR이다)
- `ci.yml` 머리 주석의 끊긴 문장, `operations.md` 가드레일 문단 앞 문장의 예외, ADR 0021의 2026-12-25 포인터, `CLAUDE.md`와 `run_checks.py`의 main으로 가는 문서만의 PR 갈래, ADR 0035의 "앞 커밋이 바꾼 코드가 남아 있으면" 정정
- `ci_job_durations.py`가 좁힌 실행을 측정에서 빼게 했다. 표지는 알림 스텝의 자동 이름이라, 실제 스텝 이름은 draft PR 실험의 실행에서 확인해야 한다
- 시험 4개(스크립트로 부르는 길, 판정 단계의 env 이름, `pull_request`에 `types`가 없음, 문서 내용을 읽지 않음)를 더했다
- 티켓에 `pr-title.yml`을 고치지 않은 까닭을 적었다

남긴 것:
- 표준 Nit(파일 이름을 찍을 때 `::stop-commands::`가 없음): `repr`가 줄바꿈을 막고 줄이 `narrow=`로 시작해 워크플로 명령이 될 수 없다
- 냄새(같은 `if:`와 echo가 여러 잡에 반복): `verify`가 건너뛴 잡을 빨강으로 세는 제약 때문이고 `test_ci_scope.py`가 지킨다

다시 돌린 것: `ruff check`·`ruff format --check`·pyright(`tools`·`tests`)·지침 검사·ADR 포인터·`mutate.py --staged`·zizmor 모두 통과. 부분 pytest(`test_ci_scope.py`·`test_run_checks.py`, `-n` 없이)는 반영 전 88개, 새 시험 4개를 더한 뒤 92개가 통과했다. 전체는 커밋의 pre-commit 결과를 여기에 적는다.

카나리아: `pr_merge_base_changed.toml`(새 명세)은 통과 4(실험군 셋이 새 문장을 옮기고 대조군 `07f0ba46`은 "없음"), `next_session_ci_job_count.toml`은 통과 4(대조군 `aa215fa`)였다. 커밋 직전 `sibling_overlap.py`가 `tests.md`와 `implement/SKILL.md`의 명세를 돌리지 않았다고 알려, 고친 문단을 묻는 `tests_rule_repo_docs`(통과 4)와 `implement_full_checks_runner`도 돌렸다. 뒤의 것은 첫 실행에서 실험군 3회 가운데 1회가 생각 단계 없이 "없음"이라 답했고(실린 컨텍스트 크기는 통과한 회차와 2토큰 차이), 다시 돌려 통과 4였다. 그 두 파일을 원천으로 든 나머지 명세(`tests_rule_*` 다섯, `implement` 셋)는 고치지 않은 문장을 물어 돌리지 않았다.

PR 직전 리뷰에 밀 주장:
- `pr-merge`와 `merge.md`: "base가 main인데 `llm`이 `skipping`이면 base가 dev일 때 돈 CI"
- `CLAUDE.md`·`run_checks.py`·`operations.md`: "전체는 그 PR의 CI가 판정한다. dev로 가는 문서만의 PR만 병합 뒤 dev의 CI가 판정한다"
- `ci_job_durations.py`: 알림 스텝의 자동 이름에 "문서만의 PR 이라"가 든다
- ADR 0035: "앞 커밋이 바꾼 코드가 남아 있으면 전부 돈다"

## 남은 일

1. ADR 0035 이력은 2026-12-25에 승인받았고 구현을 마쳤다. 커밋 전이며, 차례(슬롯)를 받아 부분 pytest와 커밋을 돌린다
2. draft PR에서 좁힘 모양과 빨강을 실제 실행으로 보고, 전부 도는 실행의 시간을 적는다(티켓 수용 기준)

## 회고에 넘길 것

회고는 이 단계를 닫는 세션이 돈다. 앞 주제(PR 776)의 사건 하나를 아직 대기열에 적지 않았다. CodeRabbit 무료 한도를 넘겨 리뷰가 돌지 않았는데 `tools/wait_ci.py`가 "리뷰가 요청되지 않았다"(종료 코드 4)로 두 번 끝났다. 열린 항목 `wait-ci-rate-limit-only-in-summary-comment`의 사건이다.
