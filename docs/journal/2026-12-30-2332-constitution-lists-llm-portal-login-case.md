# 일지: 헌법의 위젯 테스트 페이지 실제 모델 시험 설명에 로그인 모드 사이트의 사례를 더한다 (harness constitution-lists-llm-portal-login-case)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다.

> 대기열 constitution-llm-portal-login-case를 티켓 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md로 쓰고 한다
>
> 다음 작업: 받는 세션이 쓸 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md. 헌법의 위젯 테스트 페이지 실제 모델 시험 설명에 로그인 모드 사이트의 사례를 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2.
> 시작 프롬프트: 대기열 constitution-llm-portal-login-case를 티켓 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md로 쓰고 한다
> 브랜치: chore/constitution-lists-llm-portal-login-case
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-30-2338-live-model-check-and-deploy-guide.md의 "헌법의 설명"과 "다음". 나란히 여는 다른 티켓은 .scratch/harness/issues/cloud-session-sets-origin-head.md
> 이어받을 상태: 헌법 개정의 결정 기록(ADR) 이력과 판 올림은 초안을 보여 주고 승인을 받아야 한다. 그 승인은 아직 받지 않았다
> 확인할 선행 조건: 도는 세션의 대기열 항목은 견주지 못했다
> 이번 요청 범위: PR과 병합까지

## 한 일

- 티켓을 쓰고, `docs/constitution/operations.md`의 `llm_portal` 설명을 사례 둘로 고쳤다. ADR 0059에 이력 "2026-12-30 실제 모델 시험이 로그인 모드 사이트의 질문도 본다"를 더하고 헌법 판을 3.4.10에서 3.4.11로 올렸다. 대기열 항목을 닫았다.
- 설명의 문장은 `web/apps/portal/e2e/calc.llm.ts`와 `tests/test_portal_llm.py`를 읽고 썼다. 실제 모델 시험은 돌리지 않았다(제품 코드와 시험 코드를 바꾸지 않았다).

## 셀프 리뷰

`/code-review`, 고정점 `fb493a91`(`origin/dev`), 커밋 0, 파일 4, 미추적 1. 표준 축(sonnet·high) Major 1·Minor 1·Nit 1, 명세 축 Minor 2. 표준 축의 Major와 명세 축의 첫 Minor는 같은 자리다.

**고친 것**

- Major: ADR 이력이 바뀌기 전의 수락 문장을 옮겨 적었다. 그 문장은 이력 2026-12-17이 고쳐 읽게 했다. 지금의 수락 문장을 가리키게 고쳤다.
- Minor: 더한 것은 "시험 하나"가 아니라 시험 안의 "사례 하나"다.
- Minor(같은 사실의 중복): ADR 이력이 둘째 사례의 내용을 헌법과 거의 같은 문장으로 되풀이했다. 내용은 헌법이 원천이라고만 적었다.
- Nit: 헌법 문장의 "실행 주체는 `anon-` 접두"가 주체 전체의 접두로 읽혔다. `<사이트의 발급자>|<식별자>` 꼴의 식별자가 `anon-`으로 시작한다고 적었다.

**남긴 것:** 없음.

반영 뒤 `tools/check_adr_pointers.py`와 `tools/sibling_overlap.py`가 종료 0이었다(실행).

## 선택 화면의 답 (2026-12-30)

초안을 커밋해 푸시한 뒤(`18860cae`) 선택 화면으로 물었다. 질문과 고른 답의 라벨, 그 설명은 아래 그대로다.

> 질문: 저장소의 헌법(가장 위에 있는 규칙 문서)에서 '위젯 테스트 페이지를 실제 AI 모델로 시험하는 방법' 설명을 고쳤습니다. 로그인한 뒤 질문하는 사례가 빠져 있어 더했고, 판 번호를 3.4.10에서 3.4.11로 올리고 결정 기록(ADR 0059)에 이력 한 항목을 썼습니다. 제품 코드는 바뀌지 않습니다. 헌법 개정은 승인이 필요합니다. 이대로 PR을 열고 dev 브랜치에 병합할까요?
> 답: "승인하고 병합 (추천)" — PR을 열고 자동 검사(문서만 바꿔 문서 시험만 돕니다)와 리뷰 봇의 확인을 거친 뒤, 커밋 하나로 합쳐(squash) dev에 넣습니다.

선택지의 미리보기에는 헌법의 새 설명과 ADR 이력의 요약을 실었다. 이 답이 ADR 이력의 초안과 판 올림, PR과 병합의 승인이다.

첫 커밋은 제목이 99자라 commit-msg 검사(72자)가 막아 줄여 다시 커밋했다(실행). `커밋 뒤` 인계 계기가 왔고 `handoff.md`의 클라우드 조건(`lineage`의 `limit` 8에서 `depth` 8을 뺀 0이 2보다 작다)이라 넘기지 않고 잇는다.

## PR 직전 리뷰

이 컨테이너에 CodeRabbit CLI 가 없어(`which coderabbit`이 찾지 못했다, 실행) 대체 둘을 `origin/dev...HEAD`에 돌렸다. 그 앞에 `origin/dev`(PR #851)를 합쳤다. 합친 뒤 `tools/sibling_overlap.py`는 종료 0이었고 헌법 판 3.4.11에 겹침이 없었다(실행).

- `/security-review`: 지적 0건(서브에이전트가 diff 를 읽은 판정이다). 바뀐 것은 마크다운뿐이다. 처음 호출은 클론에 `origin/HEAD`가 없어 `git log origin/HEAD...`에서 실패했고 `git remote set-head origin dev` 뒤에 돌았다(실행).
- `bug-perf-review`: 유효 1건(Minor). ADR 이력이 두 사례의 원천으로 가리킨 헌법 절에는, 감싸는 시험이 사례마다 보는 판정 하나(화면의 글이 트레이스의 `run_finished` 출력에서 온 것인지)가 없다. 승인받은 헌법 문장은 그대로 두고 ADR 문장에 `tests/test_portal_llm.py`의 머리 설명을 원천으로 더했다. #851 때문에 낡은 설명은 찾지 못했다.

## 회고

후보 6. 승인 2, 기각 3, 일지에만 1, 넘김 0. 만료할 항목은 없다(`tools/queue_open_rows.py`를 돌렸다).

- 승인(고침, 새 항목 `commit-msg-heredoc-subject-unjudged-again`): 메시지 파일을 heredoc으로 쓴 호출에서 바로 커밋해, 99자 제목을 `hook_bash_commit_msg`가 미리 보지 못하고 pre-commit 뒤의 commit-msg가 막았다. 만료된 `commit-msg-subject-heredoc-same-command`의 5회차다. 훅 코드를 고치는 일은 승인받은 이 PR의 범위(문서) 밖이라 대기열에 둔다.
- 승인(회차): 넘길 깊이가 없는 세션에 인계 계기가 커밋마다 왔다. `handoff-trigger-repeats-at-depth-limit` 3회차.
- 일지에만: 클론에 `origin/HEAD`가 없어 `/security-review`가 한 번 실패했다(`cloud-session-clone-has-no-origin-head`와 같은 일). 나란히 도는 티켓 `cloud-session-sets-origin-head`가 고치는 중이라, 충돌을 피해 그 항목 파일은 고치지 않는다.
- 기각: 셀프 리뷰의 Major(ADR 이력이 고쳐 읽게 된 옛 수락 문장을 옮겼다). 리뷰가 제 몫을 했고, 풀어 쓴 문장이라 기계 검사로 잡을 꼴이 아니다.
- 기각: `tools/sibling_overlap.py`를 파이프로 쳐 종료 코드가 가려졌다. 있던 훅이 그 자리에서 알렸고 파이프 없이 다시 쳤다.
- 기각: `bug-perf-review`의 Minor(닫힌 주장 "원천"). 리뷰가 제 몫을 했다.

## 다음

1. 이 브랜치의 PR(base `dev`)을 열고 봇 회차를 지난 뒤 병합한다. 병합은 위 "선택 화면의 답"으로 승인받았다.
2. 이 세션은 클라우드 계열의 `depth` 8, `limit` 8이라 새 세션을 열지 못한다. 다음 작업은 병합 뒤 `next-session` 결정표로 정해 지시문을 사용자에게 내고, 이 세션을 연 세션에 결과를 한 줄 보낸다.
3. 앞 일지(2026-12-30-2338)에서 넘어온 것은 그대로다. portal-login의 출시 PR은 사용자가 이번에는 열지 않기로 했고, `tests/test_portal_llm.py`와 `tests/test_widget_llm.py`의 짝짓기 코드는 세 번째 사본이 생기면 공용 모듈로 뺀다.
