# 2026-12-24 남은 일지 수정 아홉 건을 대조하고 스토리북 시험 실패를 대기열에 적는다

`/tidy-checkouts`가 병합된 워크트리 둘과 로컬 브랜치 넷을 지운 뒤, "바뀐 파일이 있다"로 남긴 워크트리를 살펴본 세션이다.

> 사용자: 대조해 줘

> 사용자: 적고 지워 줘

둘째 말은 "스토리북 시험 실패 두 건을 회고 대기열에 적은 뒤, 일지 수정 아홉 건을 버리고 해당 워크트리 아홉 개와 그 브랜치를 지울까요?"에 대한 답이다. 버린 수정은 되돌릴 수 없다고 함께 알렸다.

## 대조

아홉 워크트리의 일지를 `origin/dev`(`b728a78d`)의 같은 파일과 `diff`로 견줬다(손으로 봤다). 아홉 모두 줄을 더하기만 한 수정이고, 더한 절은 dev의 그 파일에 없다(되풀이된 지시문 줄처럼 글이 같은 줄은 dev에도 있다). 아홉 브랜치의 PR은 모두 병합됐고 병합된 머리가 워크트리의 끝 커밋과 같다(`gh pr list --state all --head <브랜치>`의 출력).

| 워크트리 | PR | 커밋하지 않은 것 | 더한 줄 |
|---|---|---|---|
| `06-round-drive-record` | 370 | 인계 절 | 23 |
| `03-default-model-plugin-and-explicit-flag` | 447 | 인계 절 | 9 |
| `approval-rules-spec` | 471 | 인계 절 | 21 |
| `approval-rules-tickets` | 472 | 인계 절 | 23 |
| `rename-portal-to-widget-preview` | 558 | 인계 절 | 9 |
| `12-portal-follows-widget-settings` | 691 | 판 내기 결과 두 줄 | 3 |
| `widget-test-page-term-leftovers` | 719 | 인계 절 | 4 |
| `05-site-save-routes-and-change-log` | 723 | 인계 절 | 19 |
| `03-widget-admin-ui-app-and-operator-relay` | 725 | 인계 절 | 12 |

## dev에 없던 사실

버리기 전에 옮겨 둔다. 스토리북 실패 둘은 대기열 storybook-module-fetch-fails-precommit의 3·4회차다.

`05-site-save-routes-and-change-log`의 인계 절(2026-12-15):

> 첫 커밋 시도는 web-verify의 스토리 테스트가 모듈을 불러오지 못해(`Failed to fetch dynamically imported module`) 막혔고 이 변경은 파이썬과 문서뿐이라 같은 커밋을 다시 쳐 통과했다(손으로 봤다. 부하 탓이라는 것은 어림).

같은 절의 지시문. dev에 있는 그 일지의 앞 인계 절이 "가르지 않았다"고 남긴 물음(로컬 모델 시험을 돌려야 하는 PR인가)의 답이다:

> 로컬 모델 시험은 이 PR의 변경에 operations.md LLM 테스트 범위의 경로가 없어(git diff --name-only --merge-base origin/dev로 읽었다) 건너뛴다.

`03-widget-admin-ui-app-and-operator-relay`의 인계 절(2026-12-15):

> 그 커밋의 pre-commit: 첫 시도(1591초)는 `web-verify`가 스토리북 시험 서른 스위트의 `Failed to fetch dynamically imported module`로 막혔고(나머지 검사는 통과, 문서만 바꾼 커밋이다) 같은 코드의 CI `web`은 통과했다. 다시 치니 통과했다 **[도구가 단언한 것: 백그라운드 커밋의 종료 코드 1, 이어 0]**. 부하 탓으로 어림하고 원인은 가르지 않았다. 같은 실패가 또 나면 `diagnosing-bugs`로 간다.

`12-portal-follows-widget-settings`의 판 내기 결과(2026-12-07):

> 판 내기: 병합 커밋 382a04040312faec43d08f58f49b16ec7724fabb (출시 PR #692, 머리 4e45ee8e8)
> 판 내기 결과: 판을 냈다. 실행 47818458008 https://github.com/njh6803/agent-os/actions/runs/47818458008, v0.1.0-rc.7 (build, publish 성공)

## 회고

후보 셋: 승인 2(하나는 물어서 사용자가 승인했다, 위 둘째 인용), 기각 1.

| 후보 | 판정 | 근거가 된 조건 |
|---|---|---|
| 스토리북 시험이 모듈을 불러오지 못해 커밋이 막힌다 | 승인(사용자). 대기열 storybook-module-fetch-fails-precommit, 4회차 | 네 번의 기록. 다섯 번째에 원인부터 가른다 |
| 커밋하지 않은 인계 절 때문에 병합된 워크트리가 남는다 | 승인. 대기열 uncommitted-handoff-section-keeps-worktree, 8회차(처음에 1회차로 적은 것을 셀프 리뷰가 고쳤다) | 사건(위 표의 인계 절 여덟. `handoff.md` 2가 이미 적은 지침을 어긴 것이라 사건마다 센다), 층(지침. 병합 직전의 검사로 올릴 수 있는지는 반영할 때 본다), 되돌림(PR 하나) |
| 보고의 PR 링크에 저장소 주인을 틀리게 적었다 | 기각 | 같은 대화에서 바로잡았고 저장소에 남은 것이 없다 |

## 인계 (셀프 리뷰 직전)

세션 컨텍스트가 245,610 토큰으로 문턱을 넘은 채 `셀프 리뷰 직전` 경계에 왔다(`hook_handoff`의 출력). `handoff.md` 1의 다섯에 들지 않아 넘긴다. 이 세션의 제목은 `docs/storybook-module-fetch-queue`다. 이 세션이 번복한 결정은 없다.

- 한 것: 위 대조, 대기열 항목 둘(storybook-module-fetch-fails-precommit, uncommitted-handoff-section-keeps-worktree)과 이 일지. 모두 커밋하지 않았다. `uv run pytest -q tests/test_retro_queue_names.py tests/test_journal_names.py`가 23 passed였고, `tools/check_md_tables.py`(새 파일 셋)와 `tools/check_instructions.py`는 출력 없이 끝났다. 그 뒤 이 절과 표의 "더한 줄" 칸을 더했다.
- 남은 것, 이 차례로:
  1. 셀프 리뷰(`/code-review origin/dev`), 커밋(이 인계 절도 함께 싣는다), PR 직전 리뷰, PR, 병합. 기록만 바꾸는 면제 PR이라 티켓은 없다.
  2. 병합한 뒤 `ExitWorktree`(`keep`)로 주 체크아웃에 돌아온다. 워크트리 안에서는 가드가 다른 워크트리에 치는 git을 거부한다(이 세션에서 거부됐다).
  3. 위 표의 워크트리 아홉 개마다 `git -C <경로> diff HEAD --numstat`이 표의 "더한 줄"과 같고 바뀐 파일이 그 일지 하나뿐인지 먼저 본다. 다르면 누가 그 뒤에 고친 것이라 버리지 않고 사용자에게 묻는다. 같으면 `git -C <경로> restore --staged --worktree <일지 경로>`로 버린다.
  4. `tools/tidy_checkouts.py judge`가 `지운다`로 낸 것 가운데 이 아홉을 하나씩 지운다. 도구가 `남긴다`나 `넘긴다`로 내면 지우지 않고 이유를 보고한다.
- 사용자가 버리고 지우라고 승인한 것은 위 표의 아홉뿐이다(위 둘째 인용). 다른 워크트리의 커밋하지 않은 변경에는 닿지 않는다.

낸 지시문:

```
다음 작업: 대기열 항목 둘과 일지 docs/journal/2026-12-24-1921-storybook-module-fetch-queue.md를 PR로 병합하고, 사용자가 승인한 워크트리 아홉 개를 지운다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /tidy-checkouts
브랜치: docs/storybook-module-fetch-queue
모델: Opus 5.6 / xhigh. 2의 잇는 지시문
읽을 것: 그 일지의 "대조"와 "인계 (셀프 리뷰 직전)" 절
이어받을 상태: 인계: 셀프 리뷰 직전. docs/journal/2026-12-24-1921-storybook-module-fetch-queue.md. 커밋하지 않은 새 파일 셋이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 시작 프롬프트의 정리는 병합 뒤에 한다. 남은 차례, 지울 아홉, 사용자의 승인 원문은 일지에 있다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지. 그 뒤 일지의 아홉 워크트리를 지운다
```

open-session을 부른다 2026-12-24T10:28:58Z

## 셀프 리뷰 (이어받은 세션)

이 세션의 제목은 `docs/storybook-module-fetch-queue`다. 본 범위: base `b728a78d9`, 커밋 0개, 미추적 파일 셋. 표준 축은 Major 2·Minor 1·Nit 2, 명세 축은 Minor 1·Nit 5를 냈다. 두 축 모두 위 대조 표의 아홉 줄(PR 번호, 병합된 머리, 더한 줄 수)이 맞다고 했다.

고친 것:

- 두 축이 같은 문장을 짚었다. 둘째 대기열 항목은 싣지 않아도 된다고 적은 인계 절 때문에 스토리북 3·4회차가 dev에 닿지 않았다고 적었는데, 3회차의 인계 절은 반대로 "다음 세션이 푸시 커밋에 함께 싣는다"고 적고도 빠졌다. 여덟 절의 원문을 스크래치 스크립트로 뽑아 읽고(손으로 봤다) 셋으로 갈라 표로 적었다(넷, 둘, 둘).
- 그 항목의 회차를 1에서 8로 고쳤다. 다섯을 넘어 다음 하네스 배치의 대상이다.
- 스토리북 항목 1회차의 CPU 80%는 막힌 때가 아니라 실패한 시험을 다시 치던 때의 값이다. 3회차 커밋에는 JSON 파일 하나도 있다. 150·504의 회차를 잇지 않은 까닭을 적었다.
- 이 일지의 "그 줄은 dev의 그 파일에 없다"를 "더한 절은"으로 고쳤고, 회고의 "일지에만"을 "기각"으로 바꿨다. 버릴 아홉 건을 다시 훑어 나온 로컬 모델 시험 한 줄을 "dev에 없던 사실"에 옮겼다.

남긴 것: 없다. 인계 절 3·4단계에 대한 Nit 둘은 글을 고치는 대신 지울 때 이렇게 따른다. 바뀐 파일이 일지 하나뿐인지는 `diff HEAD --numstat`에 `status --porcelain`을 더해 본다(앞의 것은 추적하지 않는 파일을 보이지 않는다). `judge`의 인자와 `끝낸다` 줄은 `tidy-checkouts` 3대로 한다.

시험과 커밋은 다른 세션의 요청(이 PC에서 무거운 실행은 한 번에 한 세션만 돌린다)에 따라 차례를 받아 돌린다. 다시 돌린 검증은 커밋의 pre-commit으로 갈음한다.

## PR 직전 리뷰

`coderabbit-review` 서브에이전트가 커밋 전에 `coderabbit review --agent --uncommitted --include-untracked`를 쳤다(커밋 한 번이 15분을 넘어, 지적을 고친 뒤 한 번만 커밋하려고 앞에 돌렸다). 종료 코드 0, `review_completed`, 리뷰한 파일 셋, 지적 1건. `Plan : Free`, `Seat : not assigned`.

- 유효, Minor(CLI 표시는 major). 버리기 직전의 확인이 줄 수와 파일 이름뿐이라, 줄 수는 같고 내용이 바뀐 수정은 그대로 버려진다. 고쳤다: 아홉 일지의 내용 해시와 수정 시각을 아래에 적고, 버리기 직전에 같은 해시인지 본다. 다르면 버리지 않고 사용자에게 묻는다.

| 워크트리 | 일지의 sha256 앞 열여섯 자 | 마지막 수정 |
|---|---|---|
| `06-round-drive-record` | `322eee50b3ee6caa` | 2026-10-23 16:32 |
| `03-default-model-plugin-and-explicit-flag` | `a7164165f8f2ef01` | 2026-11-01 04:43 |
| `approval-rules-spec` | `5d05c92514550928` | 2026-11-05 23:12 |
| `approval-rules-tickets` | `e3508fb295202e54` | 2026-11-06 02:25 |
| `rename-portal-to-widget-preview` | `146771e28d1e92d8` | 2026-11-13 17:07 |
| `12-portal-follows-widget-settings` | `516b3d1da5d040ba` | 2026-12-07 21:27 |
| `widget-test-page-term-leftovers` | `5bfd682c7eb21e66` | 2026-12-15 13:30 |
| `05-site-save-routes-and-change-log` | `7a116ace432d7243` | 2026-12-15 18:25 |
| `03-widget-admin-ui-app-and-operator-relay` | `5f70b9b33ef0214d` | 2026-12-15 19:56 |

`sha256sum`과 `date -r`의 출력이다. 아홉 모두 사용자가 버리라고 승인한 2026-12-24보다 먼저 고쳐졌으니, 승인한 뒤에 바뀐 것은 없다.

## 다음

1. 이 PR을 병합한 뒤, 위 인계 절의 2~4단계대로 주 체크아웃에 돌아가 아홉 워크트리의 해시를 대 보고 수정을 버린 뒤 `tidy-checkouts` 3대로 지운다. 결과는 보고에만 적는다(병합 뒤라 이 일지에 실리지 않는다).
2. 대기열 uncommitted-handoff-section-keeps-worktree는 8회차라 다음 하네스 배치의 대상이다. 여는 때는 `next-session` 결정표가 정한다.
