# 일지: 평가 세트를 화면에서 고친다 (answer-eval 18)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 앱은 "사용자 입력이 아니다"라고 표시했다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/18-edit-evaluation-set-screen.md
>
> 다음 작업: .scratch/answer-eval/issues/18-edit-evaluation-set-screen.md. 평가 세트를 화면에서 고친다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/answer-eval/issues/18-edit-evaluation-set-screen.md
> 브랜치: feature/18-edit-evaluation-set-screen
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-0517-upload-and-read-evaluation-set-screen.md의 "다음" 절
> 이어받을 상태: answer-eval 19(PR #885)와 20(PR #886)이 다른 세션에서 열려 있어 같은 파일을 고칠 수 있다. 나중에 병합하는 쪽이 dev를 합친다. "클라우드 세션 중재" 세션이 보낸 안내: 대기열 항목 run-checks-out-of-memory-with-parallel-sessions(티켓 .scratch/harness/issues/run-checks-share-memory.md, 브랜치 chore/run-checks-share-memory, tools/run_checks.py. "어디로" 줄의 대상이 이 파일인 다른 대기열 항목도 함께 뺀다)는 사용자의 PC 세션이 하고 있으니 다음 작업을 고를 때 열지 않는다. 그 PR이 dev에 병합되면 이 안내는 끝난다. 다른 세션에 넘기거나 새 세션을 열면 이 안내를 지시문에 함께 적는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

이 세션에서 사용자가 직접 친 말은 없다.

## 한 일

- 평가 세트 화면에서 항목을 더하고 고치고 지우고, 이름과 읽는 법과 판정 지시문을 고쳐 한 번에 저장한다. 저장하지 않고 다른 곳으로 가려 하면 묻는다.
- 서버와 `openapi.json`은 고치지 않았다. 저장 경로(`PUT /evaluation-sets/{id}`)가 이미 있었다.
- 고친 것은 `setDraft.ts`가 초안으로 모은다. 초안은 고치기 시작한 때의 판을 통째로 들어, 저장할 때 보내는 바탕 판과 이름이 그때의 것이다. 항목 창을 연 뒤 판이 다시 읽혀도 창을 열 때의 판을 바탕으로 삼는다.
- 티켓과 명세가 정하지 않아 여기서 정한 것:
  - 422의 위치(`body.items.3.request`)를 항목 번호와 칸 이름("항목 priv-02의 요청")으로 바꿔 서버의 글 앞에 붙인다.
  - 옛 판을 보는 동안에도 초안은 남고, 옛 판 알림이 "고친 것은 남아 있고 고치던 판에서 이어 고친다"를 덧붙인다.
  - 설정 화면의 "취소"는 설정과 이름의 고침만 버리고 항목으로 돌아간다. 항목의 고침은 남는다. 고친 것이 없으면 "취소"가 없고 "항목 보기"만 있다.
  - 도구와 글귀는 한 줄에 하나씩 적는다. 고치지 않은 칸은 저장된 목록 그대로 보낸다.
  - 위젯 관리 화면의 떠나기 지키개(`leaveGuard`)를 관리 화면에 옮겨 적었다(`hooks/useLeaveGuard.ts`). 앱끼리는 서로 import하지 않는다.
  - 읽기 골격(`ReadSection`)에 `actionsWrap`을 더했다. 이 화면은 단추가 넷이라 320px에서 문서가 333px로 밀렸다(사진 비교가 잡았다). 골격의 묶음을 늘 줄바꿈하게 두 번 시도했더니 실행 패널의 닫기 단추가 아랫줄로 내려가, 이 화면만 켠다.
- 디자인 시스템 확인(`/sync-design-system 확인`, 웹 편집 훅의 알림): `clean`, 결정은 `continue`. `read_file`이 거절해 `read_shared_artifact`로 읽었고, 받은 파일 19개는 세션 기록에서 뽑았다. 19개 모두 크기가 도구가 알려 준 값과 같았다. 이 세션은 도중에 작업 프로세스가 한 번 다시 시작됐다.
- 티켓 상태를 `in-progress`로 바꾸는 것은 구현을 마친 뒤에야 했다(`implement` 절차는 코드를 고치기 전이다).

## 셀프 리뷰 (`/code-review`, 고정점 `c410626c`)

범위는 커밋하지 않은 작업 트리 전체(미추적 파일 포함)였고 사진은 뺐다. 표준 축(sonnet·high)과 명세 축 둘이 봤다.

고친 것:

- (명세 Major) 고치던 중에 남이 새 판을 저장하면 화면이 "판 4(최신)"이라 쓰고 내용은 내 초안이었다. 초안은 판의 질의가 없는 화면에만 두고, 머리와 판 고르기를 고치던 판의 것으로 바꿨다. "다른 사람이 판 4를 저장했다" 알림을 두고, 그 판은 골라 읽는다.
- (표준 Major) 이름 끝의 공백만 다른 초안이 바뀐 것으로 세졌다. `isDirty`와 `keepDraft`로 갈랐다. 입력 중인 공백은 칸에 남긴다.
- 옛 판을 읽어 오는 동안(`keepPreviousData`) 앞 판을 고칠 수 있었다. 보이는 판이 고른 판일 때만 고치게 했다.
- 사실과 다른 주석(항목 창, `hooks/queries/evaluations/sets.ts` 독스트링, 시험 주석, `setDraft.ts` 머리)을 고쳤다.
- 항목 표의 `truncate` 불리언 인자를 모양 유니언으로 바꿨다. 저장 중에는 요청 단추의 올림 클래스를 뺐다. 설정 화면의 같은 문구를 상수로 모았다.
- 요청이 빈 항목의 단추에 이름이 없었다. "요청이 비어 있다"를 적는다.
- 다시 읽다 실패해도 초안이 남는 시험을 더했다.
- `versionNote`의 불리언 인자를 객체로 바꿨다(린트가 잡았다).
- 변이 표를 고친 코드에 맞춰 다시 적고 4개를 더해 7개로 했다. 프로브 README에 줄을 더했다.

새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장):

- `EvaluationSetDetail.tsx` 머리: "초안은 판의 질의가 없는 화면에 서고, 그 화면의 머리와 판 고르기는 고치던 판의 것이다. 그사이 다른 사람이 새 판을 저장했으면 그렇게 알리고, 그 판도 골라 읽는다."
- 같은 파일: "판을 바꿔 읽는 동안에는 앞 판이 남아 보이므로(`keepPreviousData`), 보이는 판이 고른 판일 때만 고친다."
- `hooks/queries/evaluations/sets.ts`: "거절당하면 화면에 떠 있는 그 세트의 읽기를 다시 읽어 그사이 바뀐 판 번호와 이름을 알고 실패를 던진다."

남긴 것과 이유:

- `useLeaveGuard`가 위젯 관리 화면의 것과 겹친다: 앱끼리는 서로 import하지 않는다(`CLAUDE.md` 레이어, 원칙 IV의 경계를 web에서도 따른다).
- `EvaluationSetDetail`이 크다: 초안·창·저장·떠나기 상태를 한 곳이 들어야 한다. 항목 표와 설정, 창, 실패 알림, 떠나기 창은 이미 나눴다.
- 설정 화면의 "취소"는 설정과 이름의 고침이 있을 때만 보인다: 없으면 "항목 보기"가 같은 일을 하고 고친 것을 남긴다.
- 남이 새 판을 저장한 뒤에도 저장 단추는 "바탕+1"이다: 서버의 409 글이 판단의 원천이고, 화면은 경고 알림으로 따로 알린다.

명세 축의 "확인 필요"(계정 메뉴의 "내 비밀번호 바꾸기"를 눌러 "버리고 떠나기"를 고르면, 메뉴가 닫혀 떨어져 나간 링크로도 가는가)는 임시 e2e로 확인했다. 비밀번호 화면으로 갔다. 임시 파일은 지웠다.

## 검사

- 페이지 시험(`EvaluationSetPage.edit.test.tsx`)은 구현 전에 먼저 돌려 20개 가운데 18개의 빨강을 봤다. 초록이던 둘("고친 것이 없으면 묻지 않는다", "권한이 없으면 고치는 단추가 없다")은 변이로 빨강을 확인했다.
- 변이 `.scratch/answer-eval/probes/evaluation_set_edit_mutations.toml`: 리뷰 반영 뒤 7개 모두 기대대로. 일곱째는 처음에 표지만 어긋나 고쳐서 다시 돌렸다.
- 리뷰 반영 뒤 `pnpm -C web run lint`, `format`, `typecheck`: 종료 코드 0.
- 리뷰 반영 뒤 `pnpm -C web exec vitest run EvaluationSet`: 시험 48개 통과.
- 리뷰 반영 뒤 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test --trace off`): 24개 통과.
- 리뷰 반영 뒤 관리 화면 사진 비교(`pnpm -C web visual:admin`): 290개 통과. 정답은 레이아웃을 고칠 때 `visual:admin:update`로 다시 만들었고, 새 정답은 `organisms-evaluationsetdetail--edited-*`, `--item-dialog-*`, `--view-only-*`이며 화면이 바뀐 `--detail-*`, `--old-version-320-*`, `--settings-*`가 바뀌었다. 몇 장을 열어 눈으로 봤다.
- 첫 커밋 시도는 pre-commit의 `mutation tables`에서 실패했다. 항목 표를 `EvaluationSetItems.tsx`로 옮기고 옛 판 알림의 조건을 바꿔, 티켓 17의 변이 표(`evaluation_set_screens_mutations.toml`) 두 변이의 원문이 0번이 됐다. 두 변이를 새 자리로 옮겼고 13개 모두 기대대로다.
- 커밋 전에 `origin/dev`(`2b285f31`, answer-eval 19 등)를 합쳤다. 충돌 마커는 없었다. 합친 뒤 관리 화면 e2e 25개와 사진 비교 306개가 통과했다.
- PR 직전 리뷰를 반영한 뒤: `pnpm -C web exec vitest run EvaluationSet Evals Upload setFile` 247개, `lint`·`typecheck`·`format` 종료 코드 0, 관리 화면 e2e 25개, 사진 비교 306개 통과. 변이 7개 모두 기대대로.
- 다시 커밋하기 전에 볼 것: PR #875(열림, 미병합)가 이 티켓에 "평가 세트 생성" 단추를 더하려 한다. 이 브랜치의 티켓에는 없어 만들지 않았고, 병합 전에 사용자에게 묻는다.

## PR 직전 리뷰

CodeRabbit CLI는 이 컨테이너에 없어 내장 `/security-review`와 `bug-perf-review`로 대신했다.

- 보안(`/security-review`, `origin/dev...HEAD`의 `web/`): 지적 없음. 서버 글은 React 글로만 그리고, 떠나기 훅은 사용자가 누른 `<a>`를 다시 누를 뿐이며, 권한 거짓은 화면의 단추만 감춘다(판정은 서버). 정적 리뷰이고 시험, 스토리, 사진은 뺐다.
- 버그·성능(`bug-perf-review`, `origin/dev...HEAD`): Major 1, Minor 4. 지적 넷을 고쳤고 하나를 남겼다. 고친 넷은 시험을 먼저 써 빨강을 본 뒤 고쳤다.
  - (Major, 고침) 고친 채 다른 판을 읽어 오는 동안 "다른 사람이 저장한 판 3이다"가 섰다. 보이는 판이 고른 판일 때만 그 알림을 둔다.
  - (Minor, 고침) 내 저장이 성공하는 동안 캐시가 먼저 새 판이 되어 "다른 사람이 판 4를 저장했다"가 잠깐 섰다. 저장이 가는 동안에는 남이 저장한 것으로 보지 않는다.
  - (Minor, 고침) 저장이 가는 중에 떠나면 "저장하지 않았다"고 물었다. 그때는 "저장이 아직 끝나지 않았다"와 "떠나기"로 묻는다. 저장 뒤에 판의 질의를 지우던 호출도 뺐다. 저장은 판의 질의가 없는 화면에서만 누르므로 할 일이 없었고, 떠난 뒤의 새 화면 질의를 지울 수 있었다.
  - (Minor, 고침) 이름 끝의 공백만 남긴 초안이 있으면 남이 새 판을 저장한 뒤에도 옛 바탕에 묶였다. 그런 초안은 내려놓고 최신 판을 따른다.
  - (Minor, 남김) 큰 세트에 항목을 더하면 50개 나눠 보기가 풀려 전부 그린다. 새 줄이 제 자리(끝)에 보여야 하고, 비용은 더할 때 한 번이다(리뷰가 999개 세트에서 jsdom 883ms를 쟀다. 브라우저 값은 재지 않았다). 지금 묶음의 세트는 155개다.
- 반영으로 새로 쓴 사실 문장: `EvaluationSetDetail.tsx`의 "저장이 가는 동안 캐시가 먼저 새 판으로 바뀌어, 그동안에는 남이 저장한 것으로 보지 않는다."

## 회고

후보 9개: 승인 4(모두 회차를 더하거나 세기 시작하고, 이 PR에서 코드로 반영하지 않는다), 기각 5, 넘김 0. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`).

승인:

- 첫 커밋이 티켓 17의 변이 표 원문이 낡아 `check-mutations`에서 멈췄고, 전체 검사를 다 돈 뒤였다. 지침 위반은 아니고 같은 비용을 처방한 열린 항목이 있어 `precommit-cheap-checks-after-slow`에 18회차를 더했다.
- 받은 티켓을 코드를 고치기 전에 `in-progress`로 바꾸지 않았다(위 "한 일"). `received-ticket-not-marked-in-progress-first`에 2회차를 더했다.
- 디자인 시스템 확인에서 `read_file`이 거절해 `read_shared_artifact`로 읽었다. `sync-skill-lacks-cloud-artifact-tools`에 14회차를 더했다.
- 열린 PR #875가 이 티켓의 수용 기준을 늘리는 것을 커밋 직전에야 보았다. 새 항목 `open-pr-edits-ticket-unseen-at-start`(1회차). 사건은 있으나 아직 손상은 없다.

기각:

- 셀프 리뷰가 잡은 두 Major(남이 새 판을 저장한 뒤의 화면, 이름 끝의 공백): 구현 지침을 어긴 것이 아니라 리뷰가 제 몫을 한 판단이다.
- `versionNote`의 불리언 인자: 린트가 잡았다.
- 게이트 명령을 파이프로 잇고 다시 친 것, `cd`, 긴 heredoc, 맨 `python3`: 이미 훅이 알리거나 막았다.
- 백그라운드 커밋 중 Stop 훅이 "커밋하지 않은 변경"을 알린 것: 저장소 밖의 환경 훅이고 그 자리에서 설명하면 된다.
- 320px에서 단추 묶음이 문서를 민 것: 사진 비교가 잡았다.
