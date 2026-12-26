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
- `pr-merge`와 `merge.md`: base가 main인데 `llm`이 `skipping`이면 base가 dev일 때 돈 CI다
- `CLAUDE.md`·`run_checks.py`·`operations.md`: 전체는 그 PR의 CI가 판정하고, dev로 가는 문서만의 PR만 병합 뒤 dev의 CI가 판정한다
- `ci_job_durations.py`: 알림 스텝의 자동 이름에 "문서만의 PR 이라"가 든다
- ADR 0035: "앞 커밋이 바꾼 코드가 남아 있으면 전부 돈다"

## 커밋

`6232ed6d`(16:00:30~16:12:27, 11분 57초)가 pre-commit의 전체 검사를 통과했다(`parallel-checks` 673.77초, pytest 672.3초, web-verify 471.0초). 인용 대조 경고 2건은 위 주장 목록의 따옴표였고 뗐다(커밋 뒤 고침이라 아직 커밋하지 않았다).

## 인계 (둘째 세션, 커밋 뒤)

- 이 세션의 지금 제목: `chore/docs-only-pr-light-ci`(세션 id `local_471c73de-8b58-405f-9f54-0ea1ce80869f`, Sonnet 5.6 / high)
- 결정: 사용자가 ADR 0035 이력 초안에 "승인"이라고 답해 구현까지 했다. 리뷰를 반영하며 승인받은 초안의 한 문장을 사실에 맞게 고쳤다("앞 커밋이 코드를 바꿨으면"을 "앞 커밋이 바꾼 코드가 남아 있으면"으로. 동작은 그대로)고 사용자에게 알렸다
- 무거운 실행(커밋, 러너, pytest, vitest, web verify, 변이, e2e)은 세션 "커밋 실패 중재 처리"(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에 슬롯을 요청하고 신호를 받은 뒤 돌리고, 끝나면 반납한다

### 인계 지시문

```
다음 작업: .scratch/harness/issues/docs-only-pr-light-ci.md. 문서만 바꾼 dev PR의 CI를 줄이는 변경을 PR로 올려 실험으로 확인하고 병합한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 문서만 바꾼 PR의 CI를 줄이는 결정(ADR 0035 이력) 초안을 써서 보인다
브랜치: chore/docs-only-pr-light-ci
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-1303-docs-only-pr-light-ci.md
이어받을 상태: 인계: 커밋 뒤. docs/journal/2026-12-25-1303-docs-only-pr-light-ci.md 의 "남은 일"부터 한다. 커밋 6232ed6d는 pre-commit을 통과했고 푸시와 PR은 아직이다. 일지에 커밋 뒤 적은 것이 커밋되지 않은 채 있다. 초안은 승인받았고 구현도 끝났다. 워크트리 폴더 이름은 옛 이름(skip-repeated-full-tests)이다
확인할 선행 조건: 커밋, pytest, 러너, web verify, 변이, e2e는 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 시작 신호를 받은 뒤 돌리고 끝나면 "슬롯 반납"을 보낸다. 병합은 이 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: 초안을 써서 보이는 데까지, 구현은 사용자가 승인한 뒤에 한다(승인을 받아 구현까지 마쳤다. 남은 것은 PR과 병합)
```

## 남은 일

1. 푸시하고 dev로 draft PR을 연다(`.github/PULL_REQUEST_TEMPLATE.md`, `ccd_pr`의 `get_status`·`bind_pr`)
2. draft PR에서 실험 커밋으로 좁힘 모양(판정을 억지로 좁힘 → 건너뛰는 잡이 성공, `verify` 초록), 빨강(`scope` 잡 실패 → `verify` 빨강), `gh run rerun --failed`를 실제 실행으로 보고 되돌린다. 좁힌 실행의 알림 스텝 이름에 `ci_job_durations.py`의 표지 `문서만의 PR 이라`가 드는지 `gh api`의 잡 목록으로 확인한다. 전부 도는 실행의 시간을 적는다(티켓 수용 기준)
3. 티켓 수용 기준을 체크하고 Status를 done으로 바꾼다
4. PR 직전 리뷰(`operations.md` 리뷰 파이프라인 2. 위 "PR 직전 리뷰에 밀 주장"을 브리프에 싣는다), 병합은 이 워크트리 사본 `.claude/skills/next-session/merge.md`의 "워크트리에서 병합할 때"
5. 단계를 닫으며 회고(아래 "회고에 넘길 것"), 다음 지시문

## 회고에 넘길 것

회고는 이 단계를 닫는 세션이 돈다. 앞 주제(PR 776)의 사건 하나를 아직 대기열에 적지 않았다. CodeRabbit 무료 한도를 넘겨 리뷰가 돌지 않았는데 `tools/wait_ci.py`가 "리뷰가 요청되지 않았다"(종료 코드 4)로 두 번 끝났다. 열린 항목 `wait-ci-rate-limit-only-in-summary-comment`의 사건이다.

open-session을 부른다 2026-12-25T07:13:41Z

## 인계 (셋째 세션, PR 연 뒤)

- 이 세션의 지금 제목: `chore/docs-only-pr-light-ci`(세션 id `local_a9eb8ef7-254b-423b-82ff-1abcde5294d7`, Sonnet 5.6 / high)
- 이 세션이 받은 사용자 프롬프트는 앞 인계 지시문뿐이다. 새 결정이나 번복은 없다
- 한 일: 커밋 `6232ed6d`를 푸시하고 dev로 draft PR [agent-os#782](https://github.com/njh6803/agent-os/pull/782)를 열었다. 본문은 서식대로 썼고 "PR 직전 리뷰" 체크는 비워 두었다. 본문은 실험 결과를 더하겠다고 적었다
- `sibling_overlap.py`는 `origin/dev` `07f0ba46`에서 겹침이 없었다
- 푸시로 돈 CI 실행은 `51746281639`(2026-12-25 07:18:56Z 생성, 전부 도는 실행)다. 티켓이 in-progress라 `ticket` 잡과 `verify`는 빨강일 것이다(돌려 보기 전의 어림). 걸린 시간을 일지에 적는다(수용 기준)
- claude-review는 draft PR을 건너뛴다(`claude-code-review.yml`의 `if`)
- 푸시 뒤 백그라운드 보안 리뷰(security-guidance 플러그인)가 Medium 하나를 냈다. PR의 base를 dev에서 main으로 바꾸면 CI가 다시 돌지 않아 좁힌 초록이 남는다는 것이고, 제안은 `pull_request`의 `types`에 `edited`를 더하는 것이다. 고치지 않았다. 사용자가 승인한 ADR 0035 이력 2026-12-25가 이 대가를 적었고(`docs/adr/0035-...md`의 "PR이 가는 곳(base)을 dev에서 main으로 바꾸면 좁힌 초록이 남는다"), `pr-merge`와 `merge.md`가 확인 절차를 둔다. `edited`를 더하면 제목만 고쳐도 CI 전체가 다시 돈다

## 남은 일 (셋째 세션 기준, 위 "남은 일"의 2~5를 구체화)

실험 방법은 코드를 읽고 고른 것이고 돌려 보지 않았다. 실험 커밋도 pre-commit 전체(약 12분)를 지나야 해서 `SKIP` 없이 지나는 모양을 골랐다. CI는 `concurrency`가 앞 실행을 취소하므로 실행이 끝난 뒤에 다음을 푸시한다. 실행이 도는 동안 다음 커밋을 로컬에서 만들어 두면 기다림이 겹친다.

1. 좁힘 실험: `ci.yml`의 `scope` 잡 `outputs`를 `narrow: "true"`, `marker: repo_docs`로 적는다(`tests/tools/test_ci_scope.py`는 키 집합만 본다). CI의 `ticket` 잡이 티켓 done을 요구해 `verify` 초록을 보려면 같은 커밋에서 티켓 `Status:`를 잠깐 done으로 둔다. 건너뛰는 잡이 성공하고 `verify`가 초록인지, 알림 스텝 이름에 `문서만의 PR 이라`가 드는지(`gh api`의 잡 목록) 본다
2. 빨강 실험: `scope` 잡의 판정 스텝 앞에 `- run: "false"`를 넣는다(시험은 `steps[-1]`이 판정 스텝이기를 본다). `verify`가 빨강인지 보고 `gh run rerun --failed`로 다시 돌려 또 빨강인지 본다
3. 두 실험을 되돌리고, 티켓 수용 기준을 체크해 Status를 done으로 한 커밋을 푸시한다. 그 실행이 전체로 도는 것과 걸린 시간을 적는다. PR 본문에 실험 결과를 더한다
4. draft를 풀기 전에 PR 직전 리뷰(`operations.md` 리뷰 파이프라인 2, 위 "PR 직전 리뷰에 밀 주장"을 싣는다), 그 뒤 `gh pr ready`, 병합은 워크트리 사본 `merge.md`의 "워크트리에서 병합할 때"
5. 단계를 닫으며 회고(위 "회고에 넘길 것"), 다음 지시문

### 인계 지시문 (PR 연 뒤)

```
다음 작업: .scratch/harness/issues/docs-only-pr-light-ci.md. 문서만 바꾼 dev PR의 CI를 줄이는 PR 782를 실험으로 확인하고 병합한다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 문서만 바꾼 PR의 CI를 줄이는 결정(ADR 0035 이력) 초안을 써서 보인다
브랜치: chore/docs-only-pr-light-ci
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-1303-docs-only-pr-light-ci.md
이어받을 상태: 인계: PR 연 뒤. docs/journal/2026-12-25-1303-docs-only-pr-light-ci.md 의 "남은 일 (셋째 세션 기준)"부터 한다. draft PR 782를 열었고 실험 커밋과 PR 직전 리뷰와 병합이 남았다. 일지에 커밋되지 않은 기록이 있다. 워크트리 폴더 이름은 옛 이름(skip-repeated-full-tests)이다
확인할 선행 조건: 커밋, pytest, 러너, web verify, 변이, e2e는 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 시작 신호를 받은 뒤 돌리고 끝나면 "슬롯 반납"을 보낸다. 병합은 이 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: 초안을 써서 보이는 데까지, 구현은 사용자가 승인한 뒤에 한다(승인을 받아 구현까지 마쳤다. 남은 것은 PR과 병합)
```

open-session을 부른다 2026-12-25T07:20:44Z

## PR 직전 리뷰 (넷째 세션, 커밋 6232ed6d)

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5를 `--committed`, 기준 `07f0ba46`으로 돌렸다(`review_completed`, `Seat : not assigned`). CLI 지적 4건은 모두 오탐이다(scope outputs 고정값은 미커밋 실험 변경을 읽은 것, 나머지 셋은 이미 적혀 있거나 이미 그렇다). 서브에이전트의 직접 검증이 둘을 더 냈다.

- Major(유효, 고침): `pr-merge`와 `merge.md`의 "base가 main인데 `llm`이 `skipping`" 판별이 모든 출시 PR에서 걸린다. 출시 PR 머리에는 dev push 실행의 `llm` `skipping` 줄이 함께 붙는다. `gh pr checks 746 --json name,event,bucket`에서 `pull_request` 줄은 `pass`, `push` 줄은 `skipping`인 것을 이 세션이 손으로 봤다. `pull_request` 실행의 줄만 보게 고쳤다
- Minor(유효, 고침): 포크에서 온 main PR은 `llm`이 늘 `skipping`이다(`ci.yml`의 `llm` 잡 `if`). `pr-merge`에 빼는 경우로 적었다
- 확인을 부탁한 나머지 주장 셋(전체를 누가 판정하는가, 알림 스텝 이름, "남아 있으면")은 사실이라고 답했다. 좁힌 실행 자체는 리뷰 때 아직 보지 못했다
- 고친 뒤 카나리아 `pr_merge_base_changed.toml`을 다시 돌려 통과 4·실패 0이었다(`uv run python tools/canary.py --control-commit 07f0ba46 …`의 집계 줄. 대조군은 "없음")

## 인계 (넷째 세션, 커밋 뒤)

- 이 세션의 지금 제목: `chore/docs-only-pr-light-ci`(세션 id `local_82d3daac-555f-451c-b1c5-65cccb2af4a0`, Sonnet 5.6 / high)
- 이 세션이 받은 사용자 프롬프트는 셋째 세션의 인계 지시문뿐이다. 새 결정이나 번복은 없다
- 컨텍스트가 인계 문턱을 넘은 채 `549be1dc` 커밋(17:54:25~18:08:19, 13분 54초, pre-commit 전체 통과)이 끝나 넘긴다. 슬롯은 반납했다
- **`549be1dc`는 실험 커밋이고 아직 푸시하지 않았다.** `ci.yml`의 `scope` 잡 `outputs`가 `narrow: "true"`·`marker: repo_docs`로 고정돼 있고 티켓이 done이다. 고정을 되돌리지 않은 채 병합하면 안 된다. 같은 커밋에 PR 직전 리뷰 수정(`pr-merge`·`merge.md`·카나리아 명세)과 일지가 함께 실렸다

## 남은 일 (넷째 세션 기준)

1. `549be1dc`를 푸시한다. 좁힌 모양을 본다: `web`·e2e 넷·`visual`이 알림 스텝만 돌고 성공, `python`은 `repo_docs` 시험만, `verify` 초록, 알림 스텝의 자동 이름에 `문서만의 PR 이라`가 드는지(`gh api`의 잡 목록). 걸린 시간을 적는다
2. 빨강 실험: `outputs`를 `${{ steps.judge.outputs.narrow }}`·`${{ steps.judge.outputs.marker }}`로 되돌리고 `scope` 잡의 판정 스텝 앞에 `- run: "false"`를 넣는다(판정 스텝이 마지막이어야 시험이 지난다). 티켓은 done으로 둔다(빨강의 까닭을 `scope` 하나로). `verify` 빨강을 보고 `gh run rerun --failed`로 다시 돌려 또 빨강인지 본다
3. `false` 스텝을 지우고 티켓 수용 기준 상자를 체크해 커밋·푸시한다. 그 실행이 전체로 도는 것을 보고, PR 본문에 실험 결과를 더한다
4. PR 직전 리뷰는 이 세션이 `6232ed6d`에 마쳤다(위). `gh pr ready` 뒤 `merge.md`의 "병합 전"(봇 회차)과 "워크트리에서 병합할 때"
5. 단계를 닫으며 회고(위 "회고에 넘길 것"과 아래), 다음 지시문

회고에 더 넘길 것: 셀프 리뷰 두 축과 카나리아가 "base가 main인데 `llm`이 `skipping`" 판별이 출시 PR마다 걸리는 것을 놓쳤고 PR 직전 리뷰가 잡았다.

### 인계 지시문 (커밋 뒤)

```
다음 작업: .scratch/harness/issues/docs-only-pr-light-ci.md. 문서만 바꾼 dev PR의 CI를 줄이는 PR 782의 CI 실험을 마치고 병합한다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 문서만 바꾼 PR의 CI를 줄이는 결정(ADR 0035 이력) 초안을 써서 보인다
브랜치: chore/docs-only-pr-light-ci
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-1303-docs-only-pr-light-ci.md
이어받을 상태: 인계: 커밋 뒤. docs/journal/2026-12-25-1303-docs-only-pr-light-ci.md 의 "남은 일 (넷째 세션 기준)"부터 한다. 커밋 549be1dc 는 CI 판정을 "문서만의 PR"로 고정한 실험 커밋이고 푸시 전이다. 되돌리지 않은 채 병합하지 않는다. 일지에 커밋되지 않은 기록이 있다. PR 직전 리뷰는 마쳤다. 워크트리 폴더 이름은 옛 이름(skip-repeated-full-tests)이다
확인할 선행 조건: 커밋, pytest, 러너, web verify, 변이, e2e는 세션 "커밋 실패 중재 처리"(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 SendMessage로 "슬롯 요청"을 보내 시작 신호를 받은 뒤 돌리고 끝나면 "슬롯 반납"을 보낸다. 병합은 이 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: 초안을 써서 보이는 데까지, 구현은 사용자가 승인한 뒤에 한다(승인을 받아 구현까지 마쳤다. 남은 것은 PR과 병합)
```

open-session을 부른다 2026-12-25T09:09:19Z

## CI 실험 (넷째 세션)

- 전부 도는 실행 `51746281639`(커밋 `6232ed6d`, 코드를 바꾼 PR): 07:18:56Z~07:39:50Z, 20.9분. `scope`의 답은 `narrow: "false"`(`verify` 잡의 `NEEDS` 로그). 잡 시간은 `python` 20.4분(pytest 단계 18.9분), `visual` 15.8분, `web` 4.7분, `e2e-widget` 3.0분, `e2e-widget-admin` 2.2분, `e2e` 2.0분, `e2e-portal` 1.9분(`gh run view --json jobs`의 시각). `ticket`은 티켓이 `in-progress`라 빨갰고 그래서 `verify`도 빨갰다(`--log-failed`)

## CI 실험 (다섯째 세션)

- 좁힘 실행 `51760927426`(커밋 `549be1dc`): 09:12:02Z~09:14:17Z, 2분 15초. `verify` 초록. `web`·`e2e`·`e2e-portal`·`e2e-widget`·`e2e-widget-admin`·`visual`은 알림 스텝만 돌고 성공했다. 알림 스텝의 자동 이름에 `문서만의 PR 이라`가 들었다. `python` 잡은 1분 46초이고 pytest는 `53 passed, 10781 deselected in 29.78s`(`PYTEST_MARKER: repo_docs`, `gh run view --log`). `ticket`은 티켓이 done이라 초록이었다
- 백그라운드 보안 리뷰가 `549be1dc`의 고정값을 HIGH(fail-open)로 냈다. 일부러 만든 실험이라 되돌린다. 제안한 시험(outputs가 판정 단계를 가리키는지)은 이 PR의 시험이 키 이름만 보던 빈틈이라 `test_ci_scope.py`에 더했다
- 그 시험은 고정값을 둔 채 `1 failed, 29 passed`였고, `outputs`를 되돌린 뒤 `30 passed`였다(`uv run pytest -q tests/tools/test_ci_scope.py`). 빨강 실험 커밋은 되돌린 `outputs`에 `scope` 잡의 `- run: "false"`를 더한 것이다
- 커밋 `bcf70184`(18:33:43~18:47:22, 13분 39초, pre-commit 전체 통과)
- 빨강 실행 `51765505462`: `scope` 실패(`Run false`), `python`·`web`·`e2e`·`e2e-widget`·`e2e-portal`·`e2e-widget-admin`·`visual`은 `skipped`, `e2e-standalone`·`ticket`은 성공, `verify` 실패(`--log-failed`). `gh run rerun 51765505462 --failed`의 둘째 시도도 `scope`·`verify`가 실패였다(`gh run view --json attempt,jobs`)
- 다음 커밋에서 `- run: "false"`를 지우고 티켓 수용 기준을 체크했다
- 그 커밋의 첫 시도(19:28:17~)는 pytest `1 failed, 10802 passed`로 막혔다. `tests/widget_admin/test_startup_check.py`의 `test_표가_뒤처진_데이터베이스는_앱의_시작_단계_전에_시작_실패_글로_멈춘다`가 `other_connections == 1`로 빨갰다. 이 커밋은 그 코드를 건드리지 않았고, 파일만 홀로 돌리면 `10 passed`였다. 일지 2026-11-27-2335에 같은 흔들림이 한 번 있다(회고에 넘긴다). 시험을 고치지 않고 다시 커밋했다
- 커밋 `85d2940a`(19:44:13~19:55:58, 11분 45초)가 통과해 푸시했다. 뒤에 draft를 풀었다

## 봇 회차 (다섯째 세션, 머리 85d2940a)

- CI 전부 도는 실행이 모두 통과했다(`tools/wait_ci.py`의 끝 줄 `모두 통과`). CodeRabbit은 무료 한도로 리뷰하지 않았다(`Review rate limited`)
- claude-review 첫 회차는 지적 1건(Nit)이었다. `ci.yml`의 `on:` 위 주석 줄이 길다는 것이고, 이 PR이 만든 줄이라 고쳤다
- `origin/dev`(`1bd5dc4a`)를 합쳤다(`1cc0bbd9`, 충돌 없음). 대기열 항목 셋이 dev에서도 바뀌어 합친 뒤에 고쳤다

## 병합 전 충돌 (다섯째 세션)

마지막 푸시(`ebce5233`) 뒤 `origin/dev`에 agent-os#784(`3f1c6d15`)가 먼저 병합돼 `tools/wait_ci.py`가 `끝: 충돌`로 끝났다. 충돌은 `merge-md-read-whole-for-ticket-merge`의 승인 줄 한 줄이었고, dev의 18회차를 살리고 이 브랜치의 사건을 19회차로 적었다(열린 항목 `queue-approval-line-conflict-again`의 사건이다)

`cc2703ba`를 푸시한 뒤 agent-os#785(`c6a4fc90`)가 먼저 병합돼 같은 자리가 또 충돌했다. 이번에는 `wait-ci-rate-limit-only-in-summary-comment`와 `merge-md-read-whole-for-ticket-merge` 두 항목의 승인 줄이었고, dev의 17·19회차를 살리고 이 브랜치의 사건을 18·20회차로 다시 적었다. `queue-approval-line-conflict-again`은 5회차가 되어 chore 배치 조건을 채웠다. 아래 회고 표의 회차 수는 다시 적은 번호다

## 봇 회차 (다섯째 세션, 머리 ebce5233)

- CodeRabbit의 첫 리뷰는 Major 1건이었다. 포크의 문서 PR이 dev에서 줄인 검사로 초록이 된 뒤 base만 main으로 바뀌면, `pr-merge` 2단계가 포크 PR을 `llm` 판별에서 빼므로 그대로 병합된다는 것이다. 맞는 지적이라 고쳤다. 포크 PR은 닫았다 다시 열어 base가 main인 채로 CI를 돌린 뒤 본다. `ci.yml`의 `pull_request`는 `types`를 적지 않아 다시 열기에도 돌고, `gh run rerun`은 처음 이벤트를 그대로 써서 쓸 수 없다
- 카나리아(`.scratch/harness/probes/canary/pr_merge_base_changed.toml`)의 질문과 기대에 포크 문장을 더해 다시 돌렸다

## 회고

후보 8개. 승인 5(회차 4, 새 항목 1), 기각 3, 넘김 0. 만료할 항목은 없었다(`tools/queue_open_rows.py --ref origin/dev`).

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| PR 776에서 CodeRabbit 한도인데 `wait_ci`가 "리뷰가 요청되지 않았다"(종료 4)로 두 번 끝났다 | 승인(회차) | 열린 항목이 처방한 사건. `wait-ci-rate-limit-only-in-summary-comment` 18회차 |
| 병합하려고 `merge.md`를 통째로 읽어 약 2.3만 자가 실렸다(큰 결과 알림) | 승인(회차) | 열린 항목이 처방한 사건. `merge-md-read-whole-for-ticket-merge` 20회차(같은 날 agent-os#784와 agent-os#785의 세션이 18·19회차를 먼저 적었다) |
| 결정을 바꾼 뒤 `CLAUDE.md`·`run_checks.py`·`operations.md`·ADR 0021에 옛 표현이 남아 셀프 리뷰가 잡았다(둘째 세션) | 승인(회차) | 지침(작업 규약 4)을 어긴 사건. `0420` 28회차 |
| 다른 세션의 안내에 답한 턴이 "мое" 한 낱말이었고 Stop 훅이 지나갔다 | 승인(새 항목) | 사건 하나, 층은 훅, PR 하나로 되돌린다. `stray-foreign-word-passes-stop-hook`(0083의 3회차). 더하는 것이라 지금 반영하지 않는다 |
| agent-os#784와 같은 대기열 승인 줄이 충돌해 병합 커밋과 pre-commit 한 바퀴가 더 들었다 | 승인(회차) | 열린 항목이 처방한 사건. `queue-approval-line-conflict-again` 4회차, agent-os#785와의 충돌로 5회차 |
| `scope` 잡의 `outputs`를 고정해도 초록이던 시험의 빈틈 | 기각 | 백그라운드 보안 리뷰가 그 자리에서 알렸고 이 PR에서 시험을 고쳤다 |
| "base가 main인데 `llm`이 `skipping`" 판별이 출시 PR마다 걸리는 것을 셀프 리뷰 두 축과 카나리아가 놓쳤다 | 기각 | PR 직전 리뷰가 병합 전에 잡았다. 검사로 옮길 수 없고 반복이 아니다 |
| `test_startup_check`가 부하에서 `other_connections == 1`로 한 번 빨갰다 | 기각 | 받아들여 닫은 `0306`·`0332`와 같은 종류라 일지에만 남긴다 |

## 다음

- 이 PR(agent-os#782)을 병합한다. 병합 뒤 처음 나오는 문서만 바꾼 dev PR을 여는 세션이 좁힌 모양(알림 스텝, `verify` 초록)과 CI 시간을 그 일지에 적는다(티켓 `docs-only-pr-light-ci`, 닫는 조건은 아니다)
- 그 뒤의 작업은 `next-session` 결정표가 고른다
