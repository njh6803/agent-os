# ADR 이력을 쓴 뒤 본문을 처음부터 다시 읽게 한다 (harness adr-history-reread-body)

세션 제목(인계 전): `chore/adr-history-reread-body`. 시작 2026-12-29 19시쯤, 이 PC(Windows 10)의 워크트리 `.claude/worktrees/adr-history-reread-body`다.

## 사용자 프롬프트

next-session 지시문을 붙여 넣었다. 원문이다.

> 대기열 adr-pointer-missed-on-uncited-sentence을 티켓 .scratch/harness/issues/adr-history-reread-body.md로 쓰고 한다
>
> 다음 작업: .scratch/harness/issues/adr-history-reread-body.md. ADR 이력을 쓴 뒤 본문 전체를 다시 읽으라는 문장을 rules에 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 4 중 3. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: 대기열 adr-pointer-missed-on-uncited-sentence을 티켓 .scratch/harness/issues/adr-history-reread-body.md로 쓰고 한다
> 브랜치: chore/adr-history-reread-body
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md, .scratch/retro-queue/adr-pointer-missed-on-uncited-sentence.md. 나란히 도는 티켓: .scratch/harness/issues/ 아래 merge-md-split-release-path, probe-measured-mark-hook, quote-names-probe-round
> 이어받을 상태: 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납". 비용·병합 승인은 아니다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션의 대기열 범위는 견주지 못했다
> 이번 요청 범위: PR과 병합까지

## 한 일

- 티켓 `.scratch/harness/issues/adr-history-reread-body.md`를 썼다.
- `.claude/rules/adr.md` 첫 항목 끝에 문장 셋을 더했다. 포인터를 단 뒤 자기 ADR과 다음 항목이 보라는 ADR의 본문을 제목부터 끝까지 다시 읽어 바뀌는 문장을 모두 센다. 바뀐 이름으로 grep해서는 찾지 못하는 문장이 있다. 제목이 거짓이 되면 포인터를 제목 줄 바로 아래에 단다.
- 대기열 항목을 닫았다.

## 정한 것

- **처방에 둘을 보탰다.** 대기열 항목의 "어디로" 줄은 자기 ADR의 본문을 다시 읽으라는 한 문장이었다.
  - 제목: 16회차(ADR 0069)는 제목이 거짓이 됐는데 규칙의 글이 본문 문장만 들어 빠졌고, 그 회차 줄이 반영할 때 제목도 든다고 적었다. 포인터 자리는 ADR 0069가 쓴 모양(제목 줄 바로 아래)이다(파일을 읽었다).
  - 다른 ADR: 회차의 여럿(5·6·7·10·11·13회차 등)이 새 ADR이나 이력이 다른 ADR의 문장을 바꾼 것이라, 다시 읽을 범위에 그 ADR도 넣었다.
- **검사는 만들지 않았다.** 빠진 포인터는 문장의 뜻을 읽어야 가려진다(`tools/check_adr_pointers.py` 독스트링을 읽었다).
- **12회차의 꼴은 남는다.** 이력을 아예 쓰지 않은 것이라 이 문장이 잡지 못한다.

## 확인

- 카나리아 `.scratch/harness/probes/canary/adr_rule_reread_body.toml`: 통과 4(claude 2.1.325). 실험군 셋이 새 구절 둘을 옮겼고, `paths` 밖을 읽은 대조군은 두 물음에 "없음"이라 답했다.

## 인계 (셀프 리뷰 직전)

`hook_handoff`가 컨텍스트 230,639 토큰으로 `셀프 리뷰 직전`에 계기를 냈다(훅의 문장을 읽었다). 변경 다섯 파일은 커밋하지 않은 채 워크트리에 있다. 셀프 리뷰, 커밋, PR, 병합이 남았다. 셀프 리뷰 전의 `tools/sibling_overlap.py`는 함께 고친 파일과 번호 겹침이 없다고 냈고, 남은 지적 하나(그때 없던 이 일지의 인용)는 일지를 만들어 풀었다(다시 돌리지는 않았다).

낸 지시문(인계할 때):

```
다음 작업: .scratch/harness/issues/adr-history-reread-body.md. ADR 이력을 쓴 뒤 본문 전체를 다시 읽으라는 문장을 rules에 더한다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 4 중 3. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 대기열 adr-pointer-missed-on-uncited-sentence을 티켓 .scratch/harness/issues/adr-history-reread-body.md로 쓰고 한다
브랜치: chore/adr-history-reread-body
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-29-1919-adr-history-reread-body.md. 나란히 도는 티켓: .scratch/harness/issues/ 아래 merge-md-split-release-path, probe-measured-mark-hook, quote-names-probe-round
이어받을 상태: 인계: 셀프 리뷰 직전. 무거운 실행(커밋, pytest, compose up 등)은 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0에 "슬롯 요청"을 보내 차례를 받고 끝나면 "슬롯 반납"(비용·병합 승인은 아니다). 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지 docs/journal/2026-12-29-1919-adr-history-reread-body.md
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 클라우드 세션의 대기열 범위는 견주지 못했다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-29T10:21:15Z

## 이어받은 세션: 셀프 리뷰 (2026-12-29 19:29 무렵)

`/code-review`를 base `113954bb`, 추적 파일 2개와 미추적 파일 3개로 돌렸다. 표준 축은 Major 1, Minor 2, Nit 2, 명세 축은 Major 1, Minor 2, Nit 2를 냈다(서브에이전트 보고).

- **고친 것.**
  - (두 축 Major) 새 문장이 "포인터를 단 뒤에는"으로 시작해 포인터를 하나도 달지 않은 세션이 건너뛰었다(대기열 9회차의 꼴). 첫 항목에서 떼어 "이력이나 새 ADR을 쓴 뒤에는, 포인터를 하나도 달지 않았어도"로 시작하는 독립 항목으로 만들고 둘째 항목 뒤에 뒀다.
  - (두 축 Minor) "문장마다 포인터가 있는지"가 이어진 문장은 묶음에 하나라는 항목과 어긋나, "걸리는지"와 묶음 단서로 고쳤다.
  - (두 축 Minor) "제목"이 이력의 `###` 제목과 헷갈려 "ADR 제목(`#` 줄)"이라 적었다.
  - 카나리아의 질문과 `expect`를 새 문장에 맞췄고, 티켓과 대기열 닫힘 줄을 새 계기와 범위로 고쳤다.
- **남긴 것.**
  - 둘째 항목이 보라는 ADR의 본문을 모두 통째로 읽으면 양이 많을 수 있다(표준 축 Nit, `operations.md` 경로 grep이 ADR 16개를 낸다고 그 축이 적었다. 여기서는 다시 세지 않았다). 둘째 항목이 이미 그 본문을 보라고 하고, 좁히면 같은 누락이 다시 난다고 보아 그대로 둔다(어림).
  - 티켓의 "검증 명령이 모두 초록이다" 체크(두 축 Nit): 같은 커밋의 pre-commit이 통과해야 커밋이 생기므로 커밋 시점에는 참이다. 실패하면 커밋이 없다.
- **다시 돌린 것.** 고친 판으로 카나리아를 다시 돌려 통과 4, 실패 0이었다(`tools/canary.py` 출력. 실험군 셋이 `expect` 셋을 옮겼고 대조군은 "없음" 둘). `tools/check_adr_pointers.py`는 출력 없이 끝났다(고치기 전 판에서 돌렸다. ADR 파일은 이 브랜치가 고치지 않았다).

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5로 미커밋 변경 다섯 파일을 봤고 `review_completed`, findings 0이었다(서브에이전트 보고). 좌석은 `Seat: not assigned`였는데 리뷰는 끝까지 돌았다(같은 보고). 서브에이전트가 따로 적은 참고(새 문장에 "달지 않는 것" 예외가 다시 적혀 있지 않다)는 같은 파일의 "달지 않는 것" 항목이 함께 실리므로 고치지 않는다.

## 조정

- 커밋의 pre-commit은 중재 세션 `local_617377f8`이 차례를 준다. 21:45 안팎으로 본다고 답했다(그 세션의 메시지).
- 다른 세션("남은 작업량 확인", `local_ab16ae9c`)이 사용자의 말을 전했다. 원문 인용은 이렇다(그 세션이 옮긴 것이고 이 세션이 직접 들은 말은 아니다).

> 사용자: 하던 것만 끝내게 해줘 / 지금 맡은 일은 병합까지 하고, 새 정비 작업은 열지 말라고 전합니다

  그래서 병합 뒤 다음 일이 하네스 티켓이나 대기열 항목이면 세션을 열지 않고 지시문만 보고에 남긴다.

`tools/sibling_overlap.py`는 첫 실행에서 `git diff`가 "Not a git repository"로 끝났다. `git worktree list --porcelain`에 `canary-control-9by7y1kb/113954b`가 `locked initializing`으로 있었다. 다른 세션의 카나리아가 만드는 중인 워크트리가 원인이라고 본다(어림). 조금 뒤 다시 돌리니 번호 겹침과 함께 고친 파일 없이 끝났다(도구 출력).

사용자가 이 세션에 직접 말한 것이다(2026-12-29 밤).

> 사용자: 병합 후에는 새 세션은 열지마.

## 커밋과 푸시 전 검사

- 첫 커밋 `16465242`: 11분 14초, pre-commit 모두 통과(ruff 둘은 `.py`가 없어 `Skipped`).
- 푸시를 훅이 막았다(`origin/dev`보다 3커밋 뒤). `de560d31`을 합쳤고, 검사 차례를 기다리는 동안 PR 809가 병합돼 `2ce9f0f4`를 다시 합쳤다. 둘 다 충돌이 없었다(`git merge` 출력).
- 합친 나무에서 `pnpm -C web install --frozen-lockfile` 뒤 `ruff check`, `ruff format --check`, `tools/sibling_overlap.py`, `tools/run_checks.py`가 모두 통과했다(러너는 00:07:47~00:18:23).
