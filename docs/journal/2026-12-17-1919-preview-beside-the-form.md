# 2026-12-17 (19:19) 위젯 관리 화면의 사이트 화면에 양식 옆의 미리보기를 붙인다 (portal-admin 티켓 11)

브랜치 `feature/11-preview-beside-the-form`, 워크트리 `.claude/worktrees/11-preview-beside-the-form`. 모델 Sonnet 5.5. 한 세션이 컨텍스트 압축을 한 번 거치며 구현부터 셀프 리뷰까지 했다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: .scratch/portal-admin/issues/11-preview-beside-the-form.md

다음 작업은 "사이트 화면의 양식 옆에 저장하지 않은 값으로 그린 위젯 미리보기를 붙인다(보는 상태 일곱, 밝기 단추, 좁은 폭에서는 화면 머리의 "미리보기" 단추로 연다)"였고, 범위는 "PR과 병합까지"다. 지시문이 정한 것은 셋이다. 일지 "다음"이 뒤로 넘긴 일은 11의 수용 기준이 아니므로 하지 않는다. 09(등록 화면)와 나란히 돌아, 병합 직전에 `git fetch origin`으로 09가 dev에 들어왔는지 보고 들어왔으면 등록 화면에도 미리보기를 붙인다. 무거운 실행(전체 pytest, 전체 pre-commit, 전체 변이, e2e, 사진 갱신)은 중재 세션에 순서를 청해서 한다. 사용자의 정정이나 방향 전환은 없었다.

## 셀프 리뷰(`/code-review`)와 고친 것

범위는 base `86904322`(`origin/dev`), 수정한 파일 13, 커밋 0, 미추적 파일 8(디렉터리 `lib/preview/`의 넷 포함). 표준 축(sonnet, high)과 명세 축을 서브에이전트로 나란히 돌렸다. 전체 시험과 전체 검사는 중재 세션이 순서를 쥐어 두 축에 돌리지 말라고 했고, 명세 축은 앱의 시험(`SitePage.preview` 28건, 스토리 와이드 9건·내로우 23건)만 돌렸다. 아래 판정은 보고의 말을 코드와 문서에서 직접 열어 확인한 뒤 한 것이다.

- **고쳤다, 표준 축 (a): 갈래를 고르는 불리언 칸 셋.** `CODING_STANDARDS.md`의 "갈래를 고르는 데이터클래스·인터페이스의 불리언 칸은 열거(TypeScript는 문자열 유니온)로 둔다"가 `PreviewPanel`의 `titled: boolean`, `Dialog`의 `fill?: boolean`, 스토리의 `dialog?: boolean`에 걸린다(그 줄을 읽었다). 린터는 이 자리를 보지 않는다. 각각 `placement: "beside" | "dialog"`, `width?: "form" | "fill"`, `place?: "panel" | "dialog"`로 바꿨다. 동작과 그림은 그대로다.
- **고쳤다, 표준 축 (b): 중복과 이름.** `SiteEditor`에 같은 처리기 쌍이 두 번 있어 한 번씩만 만들어 둘 다에 넘긴다(`pickState`, `pickDark`). `PreviewDialog`가 `Parameters<typeof …>`로 얻던 props는 `PreviewPanelProps`를 내보내 쓴다. `screen.ts`의 `SITE_PLACEHOLDER`는 입력창 `placeholder`와 낱말이 겹쳐 `SAMPLE_SITE_NAME`으로, 약 100줄이던 `previewScreenOf`에서 로그인 쪽 조립(줄, 안내, 만료 알림)을 `loginViewOf`로 뺐다. `SiteHeader` 머리 주석의 "더 보기 단추 옆에"는 더 보기 단추가 없는 사이트에서 틀려 고쳤다.
- **고쳤다, 명세 축 (a2): 좁은 폭 창에 흐린 안내 줄이 없었다.** 디자인 `mk-site-m.dc.html`의 창은 제목 줄 아래에 "저장하지 않은 값으로 그린다. 질문은 보내지 않는다."를 둔다(`-o`로 그 줄의 앞뒤를 잘라 읽었다). `PreviewPanel`이 안내 줄은 두 자리 모두에 그리고 제목(`h2`)만 칸에서 그린다. 시험(`SitePage.preview.test.tsx`)과 `NarrowDialog` 스토리가 창 안의 안내 줄을 단언한다. 이 줄이 더해져 창의 사진 정답이 바뀐다.
- **고쳤다(일부), 명세 축 (a3): 네트워크 감시의 시작점.** 감시를 사이트를 연 뒤에 건다는 지적이다. 처음 그림은 사이트를 불러오는 요청과 같은 때에 그려져 둘을 가를 수 없어 그 한계를 시험 주석에 적었다(이 설명과 그 감시는 뒤에 틀렸음이 드러나 고쳤다. 아래 "PR 직전 리뷰(CodeRabbit CLI)와 반영"). 대신 그 뒤의 다시 그리기를 넓혀, 보는 상태 일곱과 밝기 단추에 더해 칸을 고쳐 다시 그리는 길까지 감시한다(`XMLHttpRequest`와 `sendBeacon`은 보지 않는다. 위젯 화면 부품이 그것을 부르는지는 열어 보지 않았다).
- **고쳤다, 사진을 열어 보다 찾은 것(두 리뷰가 보지 못했다): 좁은 폭 창의 위쪽이 잘렸다.** 사진 정답을 갱신한 뒤 `pages-sitepreview--narrow-dialog-320-light.png`를 열어 보니 제목과 안내 줄이 없고 "보는 상태" 선택 칸이 맨 위에 붙어 있었다. `Dialog`의 바깥 요소가 `items-center`로 가운데 정렬해, 창이 화면(640px)보다 높으면 위쪽이 스크롤 범위 밖으로 밀려 굴려도 닿지 못한다. 스토리 `NarrowDialog`에 "제목의 위쪽 좌표가 0 이상"이라는 단언을 먼저 더하자 `expected -91 to be greater than or equal to 0`으로 빨갰다(손으로 쳤다, 320×640). 바깥 요소의 `items-center justify-center`를 걷고 카드에 `m-auto`를 주었더니 두 폭의 스토리 시험이 12파일 84건 통과했다(손으로 쳤다). `m-auto`는 짧은 창은 가운데에 두고 긴 창은 위에서부터 굴리므로 08의 확인 창 사진은 달라지지 않아야 하고, 이것은 갱신한 사진으로 본다.
- **남겼다, 명세 축 (a1): "화면 가득"의 높이.** 디자인의 창은 `inset: 0`이고 위젯이 남는 높이를 채운다. 구현은 폭만 채우고(`Dialog width="fill"`, 바깥 여백 `p-2`) 위젯 틀 높이는 넓은 폭의 칸과 같은 520px로 둔다. 같은 높이여야 "미리보기와 실제 위젯이 다른 것은 입력뿐"(명세 "미리보기")이 두 자리에서 같게 서고, 320×640 화면에서는 창이 내용보다 낮아 `overflow-y-auto`로 굴러 사실상 화면을 채운다는 까닭이다. 높이까지 채우려면 `Dialog`가 높이를 쥐고 위젯 박스가 남는 높이를 받게 바뀌어야 해 이 티켓에서는 하지 않았다. PR 본문에 적는다.
- **남겼다, 명세 축 (a2의 닫기).** 디자인은 닫기를 제목 줄의 X 단추("미리보기 닫기")로 그린다. 구현은 아래쪽 "닫기" 보조 단추이고 Esc로도 닫힌다. `Dialog`에 제목 줄의 단추 자리를 더하는 일이라 이 티켓의 수용 기준 밖이다. PR 본문에 적는다.
- **남겼다, 명세 축 (c): 만료 상태에 줄이 없다.** 디자인 `mk-preview-states.dc.html`의 "로그인 시간이 끝남"은 줄에 이름과 로그아웃을 그린다. 구현은 줄이 `null`이다. 명세 "미리보기"는 "미리보기와 실제 위젯이 다른 것은 입력뿐"이라 하고 상태마다 견본 입력이 `ConnectedWidget`의 같은 상태를 따른다. 그 파일의 345행은 `screen.kind !== "expired"`일 때만 로그아웃된 줄을 만든다(코드를 읽었다). 그림의 줄은 "화면과 다르게 짓는 것"에 없는 차이라 PR 본문에 정직하게 적는다.
- **남겼다, 표준 축 냄새(판단).** `view.dark`와 `onDark`가 불리언이고 호출부에서 문자열로 한 번 오간다는 지적은, 밝게와 어둡게 둘 가운데 고르는 값이지 갈래를 고르는 플래그가 아니고(규칙 문구는 "갈래를 고르는") 바꾸면 스크린·뷰·시험 60여 건이 함께 바뀌어 두었다. `form, view, onState, onDark` 묶음이 세 곳(패널, 창, 스토리)을 오가는 것, `previewThemeOf`와 `previewScreenOf`가 한 렌더에서 설정을 두 번 읽는 것(`readWidgetSettings`가 순수 함수이고 입력이 작다), `WIDGET_BOX`의 인라인 px(위젯 래퍼에만 쓰는 인라인 style이다. 판정자가 막지 않는다), `SiteHeader`의 `openLink === null` 되풀이(07의 코드)는 모두 읽을 만한 크기라 두었다.
- **근거를 확인했다(명세 축 c, CSS 주석).** `widget-admin-ui.css`의 "그 줄이 빠지면 미리보기를 그리는 스토리의 시험이 잡는다"는 이 세션이 `@import "@agent-os/widget-ui/source.css";`를 지우고 스토리 시험을 돌려 `SitePreview` 스토리 8건이 "규칙 없는 클래스"로 실패하는 것을 본 뒤 복원했다(손으로 쳤다. 명세의 옛 실험이 아니다).
- **확인했다, 범위 밖.** 등록 화면 미리보기(09가 아직 dev에 없다. `git log HEAD..origin/dev`가 비어 있었다), 일지가 뒤로 넘긴 일, 14의 이미지 파일(`COPY packages/widget-ui/package.json`이 이미 있다), 견본 대화의 도구 이름 "주문 조회"(명세는 "도구 줄 하나"만 정한다).

반영으로 새로 쓴 사실 문장(밀 주장): '실제 위젯은 로그인 시간이 끝남에서 로그아웃된 줄을 그리지 않는다'(`screen.ts`의 `loginViewOf` 주석, `ConnectedWidget.tsx` 345행을 읽었다), '처음 그림은 사이트를 불러오는 요청과 같은 때에 그려져 가를 수 없다'(`SitePage.preview.test.tsx` 주석. 시험으로 재지 않은 설명이다), '디자인의 창은 제목 줄 아래에 안내 줄을 둔다'(`mk-site-m.dc.html` 78행을 읽었다).

## 변이 확인

표는 `.scratch/portal-admin/probes/preview_mutations.toml`(변이 14건). 규칙 시험과 화면 시험과 스토리 시험이 구현을 지은 뒤에 쓰여 빨강을 본 적이 없으므로, 규칙 하나씩을 바꿔 그 시험의 어느 단언이 빨개지는지 봤다. 첫 판은 표지를 자리표시자로 두고 돌려 실패 출력을 모은 뒤, 고른 단언의 실패 문구(`expected 40 to be 100 // Object.is equality` 꼴)로 표지를 정했다. 코드 조각이나 시험 원문의 문구는 표지로 고르지 않았다. 변이 14의 실패 문구는 도구가 보여 준 출력에서는 빈 줄 뒤라 잘려 있어, 변이를 손으로 넣고 같은 시험을 돌려 원본에서 `expected -91 to be greater than or equal to 0`을 읽었다. 변이 15는 같은 방법으로 `규칙 없는 클래스 min-h-0`을 골랐다. `--check`가 통과했고 전체 실행이 14건 모두 기대대로 빨개졌다(종료 0). 돌린 뒤 변이가 남긴 흔적이 작업 트리에 없는 것을 grep으로 봤다.

- 뺀 변이 하나: `previewSettingsOf`의 `mode: form.mode === "device" ? null : form.mode`를 `mode: form.mode`로 바꾸는 것. 돌려 보니 24건이 모두 초록이었다. 원인은 시험의 틈이 아니라 두 코드가 같은 값을 내는 것이다. `readWidgetSettings`가 목록 밖의 값 "device"를 null로 되돌리고 문제 목록에만 한 줄을 더하는데, `previewSettingsOf`가 그 문제 목록을 버린다(코드를 읽었다). 그래서 변이 표 머리 주석에 까닭을 적고 표에서 뺐다. 그 줄은 "기기 설정을 따른다"가 위젯 설정의 값이 아님을 코드에 적어 두는 구실만 한다.

## 확인한 것

- 앱 시험(node, widget-admin-pages): 26파일 600건 통과. 스토리(와이드, 내로우): 12파일 84건 통과. eslint, prettier, `tsc --noEmit`이 바꾼 파일에서 깨끗했다.
- 중재 세션의 슬롯 안에서(모두 손으로 쳤다): `visual:widget-admin:update` 세 번 종료 0, 위젯 관리 화면 e2e 11건 두 번 통과(둘째는 Dialog 마지막 수정 뒤), `visual:widget-admin` 비교 80건, `visual:widget` 비교 112건, 위젯 e2e 58건, `deploy/images/widget-admin-ui.Dockerfile`로 이미지 빌드 성공(`COPY packages/widget-ui/package.json`이 이미 있어 줄은 더하지 않았다, 시험 이미지는 지움).
- 위젯 사진 정답은 바뀌지 않았다. `web/tools/visual.test.ts`는 위젯 관리 화면의 작업공간 링크에 `@agent-os/widget-ui`를 더해 7건 통과.
- 실제 모델을 부르는 위젯 e2e(`-m llm_widget`): 2건 통과, 186초. LLM 토큰 합계 24,055(입력 23,715, 출력 340), 트레이스 3개, 모델 호출 6건(손으로 쳤다). 돌린 까닭은 `CLAUDE.md`의 검증 명령이 위젯을 건드린 변경에 이것을 치라고 해서다(`web/apps/widget/lib/resolve.ts`가 상수를 `@agent-os/widget-ui`로 옮기고 다시 내보낸다). 중재 세션은 비용이 드는 실행의 승인을 정하지 않는다고 해서 시간 슬롯만 받았고, 승인은 이 지침에 따랐다.

## 커밋

커밋 `2c704e05`(브랜치 `feature/11-preview-beside-the-form`). 전체 pre-commit을 중재 세션의 슬롯에서 두 번 돌렸다. 첫 판(약 15분)은 web-verify의 `apps/portal/server/handler.test.ts` 4건이 "로그인을 확인하지 못했다(TimeoutError)"로 503이 되어 실패했다. 이 변경이 건드리지 않은 곳이고, 그 파일만 따로 치면 67건이 4초에 통과했다(손으로 쳤다). 중재 세션이 같은 때 다른 세션의 전체 검사가 짧게 겹쳤다고 알렸다. 같은 변경으로 다시 돈 둘째 판은 775초에 모두 통과했다. 첫 판에서 pytest·pyright·lint-imports·check-ticket 등은 이미 통과했고, 둘째 판이 모두 통과해 같은 시험이 두 번 연속 실패한 것은 아니다.

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `커밋 뒤` 경계에 와서 새 세션으로 넘긴다. 이 세션의 제목은 `feature/11-preview-beside-the-form`이었다. 이 세션이 받은 요청 범위는 "PR과 병합까지"다.

남은 일(순서대로):

1. PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인 2)를 푸시 전에 한다. 이 세션은 셀프 리뷰(`/code-review`)까지만 했다. 이 일지의 "반영으로 새로 쓴 사실 문장" 셋(위 셀프 리뷰 절 끝)을 밀 주장으로 넘긴다. 무거운 실행(전체 pytest, 전체 pre-commit 등)이 필요하면 아래 중재 세션에 청한다.
2. 푸시하고 dev로 PR을 연다. 열자마자 `@coderabbitai review`를 남기고 `mcp__ccd_pr__get_status`로 PR을 묶는다. 본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
3. 봇 회차와 반영(`next-session` `merge.md` 2). 고치면 다시 푸시한다.
4. 병합 직전에 `git fetch origin`으로 09(등록 화면)가 dev에 들어왔는지 본다. 들어왔으면 등록 화면(`NewSitePage.tsx`)에도 같은 미리보기를 붙인다. 비운 칸은 위젯의 기본값으로 그리고, 위젯의 이름과 에이전트가 모두 비어 있으면 위젯 머리에 흐린 "위젯의 이름"을 둔다. 이 세션이 마지막으로 본 때(`git log HEAD..origin/dev`가 비어 있었다) 09는 dev에 없었고, 그래서 티켓의 09 줄에 "09가 붙인다"고 적었다. 붙이면 티켓의 그 줄과 PR 본문을 고친다.
5. `next-session`의 `merge.md` "워크트리에서 병합할 때"를 Read로 열어 따라 사용자에게 묻지 않고 병합한다. 병합 뒤 일지의 PR 직전 리뷰·회고·다음 절을 마무리하는 것도 그 순서에 든다. 이 일지에는 아직 PR 직전 리뷰, 회고, 다음 절이 없다.

PR 본문에 적을 것(정직하게): "화면 가득"은 폭만 채우고 위젯 틀 높이는 넓은 폭의 칸과 같은 520px다(위 셀프 리뷰 절의 남긴 것). 닫기는 디자인의 X 단추 대신 아래쪽 "닫기" 보조 단추다. 로그인 시간이 끝남 상태에는 줄이 없다(`ConnectedWidget`을 따른다). 처음 그림은 사이트를 불러오는 요청과 같은 때에 그려져 네트워크 감시가 둘을 가르지 못한다. 변이 표에서 `mode: form.mode` 변이는 같은 결과를 내는 변이라 뺐다(위 변이 확인 절). `-m llm_widget` 2건 통과(186초). 등록 화면은 09가 붙인다(4가 바뀌면 그에 맞게).

무거운 실행의 규약(사용자의 지시): 전체 pytest, 전체 pre-commit, 전체 변이, e2e, 사진 정답 갱신은 중재 세션 `local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`("커밋 실패 중재 처리")에 SendMessage로 청한다. "[슬롯 시작]"이나 "[커밋 시작]"을 받은 뒤에만 시작하고, 끝나면 "슬롯 반납"과 결과(성공 여부, 해시, 소요 시간, 실패한 검사 이름)를 보낸다. 중재 세션이 답하지 않으면 사용자에게 묻는다. 그 세션은 돈이 드는 실행의 승인은 정하지 않는다(그 판단은 `CLAUDE.md`와 사용자의 몫이다). 슬롯 동안은 별도 pytest를 돌리지 않는다. 첫 메시지에 "이 세션은 11을 이어받은 새 세션이고 앞 세션의 주소는 더 쓰지 않는다"를 알린다.

### 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/11-preview-beside-the-form.md. 양식 옆의 미리보기 변경이 커밋 2c704e05까지 끝났다. PR 직전 리뷰, 푸시와 PR 열기, 병합까지 잇는다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/11-preview-beside-the-form.md
브랜치: feature/11-preview-beside-the-form
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-17-1919-preview-beside-the-form.md 의 "인계" 절(남은 일 다섯, PR 본문에 적을 것, 중재 세션 규약)
이어받을 상태: 인계: 커밋 뒤. 일지는 docs/journal/2026-12-17-1919-preview-beside-the-form.md 이고 커밋 2c704e05 뒤에 이 일지 변경이 아직 커밋되지 않았다(푸시 전에 같은 브랜치에 커밋한다). 티켓은 done이고 수용 기준이 모두 체크되어 있다
확인할 선행 조건: 09(등록 화면)가 dev에 들어왔는지는 병합 직전에 git fetch origin으로 확인하지 못했다(마지막으로 볼 때는 없었다)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-17T11:34:02Z
열기가 폴더 오류로 멈췄다(새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다, 보내지 않았다). 지시문은 새 세션 화면에 남았다. 사람이 환경과 모델을 골라 보내면 새 세션이 이어받고, 보내지 않으면 이 세션(제목은 인계함)이 그대로 이어도 된다.

open-session을 부른다 2026-12-17T11:40:38Z (사용자가 다시 시도하라고 했다)
인계 못함 커밋 뒤: open_session.ps1이 두 번(20:34, 20:40 KST) 같은 폴더 오류(새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다)로 보내지 않고 멈췄다. 제목을 되돌리고 이 세션에서 "인계" 절의 남은 일을 잇는다. 새 세션 화면에 지시문이 남아 있을 수 있으니 사람이 보내지 말고 지워야 한다(보내면 같은 브랜치의 세션이 둘이 된다).

## 인계를 이어받은 세션

새 세션(`feature/11-preview-beside-the-form`)이 같은 브랜치의 앞 세션(74daac)이 아직 작업 중(busy)으로 보여 사용자에게 어느 쪽이 이어갈지 물었다. 일지가 앞 세션의 인계 실패("이 세션에서 잇는다")를 적고 있어, 둘이 함께 푸시하면 충돌하기 때문이다.

> 사용자: (선택) "이 세션이 잇는다" — 앞 세션(74daac)은 사용자가 멈추거나 닫는다는 전제로, 이 세션이 일지 커밋, 푸시, PR 열기, 병합까지 진행한다.

시작 때 `git fetch origin` 뒤 `git log HEAD..origin/dev`가 비어 있어 09(등록 화면)는 dev에 아직 없었다(손으로 봤다).

## PR 직전 리뷰(CodeRabbit CLI)와 반영

앞 세션이 `coderabbit-review` 서브에이전트(`--committed --base origin/dev`, 23개 파일)를 돌렸고 `review_completed`로 끝났다. CLI 지적은 0건이고 서브에이전트가 코드를 읽어 낸 지적이 6건(Minor 3, Nit 3)이다(앞 세션이 보낸 메시지의 보고를 옮겼다). 이 세션도 같은 서브에이전트를 한 번 띄웠으나 앞 세션의 결과가 이미 있어 최종 보고를 기다리지 않았고, 이 세션에서 읽은 중간 보고는 유효 0·보류 2·오탐 6이었다. 다시 돌리지 않았다. 판정은 앞 세션의 것을 이 세션이 코드에서 다시 확인해 받았다.

- **고쳤다(Minor, 유효): 고지 전문이 빈 `gateless`에서 로그인 줄을 그렸다.** `ConnectedWidget.tsx`는 `ready = receiving.status === "ready" && !misconfigured`이고 줄을 `ready`일 때만 짓는다(265~270행, 329행을 열어 읽었다). 설정이 올바르지 않은 화면에는 줄이 없는데 미리보기는 `loginViewOf`가 지은 줄을 그대로 실었다. `previewScreenOf`가 `gateless`일 때 `{ ...login, line: null }`을 돌려주게 했다. `screen.test.ts`의 "고지 전문이 비면…" 사례에 `expect(props.login.line).toBeNull()`을 더했다. 고침을 풀어 시험을 돌리니(손으로 쳤다) `expected { Object (kind, button) } to be null`로 빨갛고 고치면 24건이 통과했다. 변이 표 8번(`preview_mutations.toml`)에 그 줄을 지우는 변이를 더했고 `tools/mutate.py`가 기대대로 빨강을 보였다.
- **고쳤다(Minor, 유효): "서버에 아무것도 묻지 않는다" 시험의 감시가 요청을 하나도 보지 못했다.** 앞 세션 지적은 "처음 그림을 못 잰다"였다. 그것을 고치려 `vi.spyOn(globalThis, "fetch")`를 `openSite()` 앞으로 옮기고 사이트 읽기가 잡히는지 `calls.length > 0`을 단언하자 0으로 빨갰다(손으로 쳤다). 요청 클라이언트(`openapi-fetch`)가 클라이언트를 만들 때 전역 `fetch`를 쥔다는 것은 `web/packages/widget-admin-client/src/clients.test.ts` 머리 주석이 적고 있다(그 주석을 읽었다). 곧 스파이는 처음부터 어느 요청도 보지 못했고, 옛 시험은 아무 일이 없어도 통과했다. 감시를 MSW의 `network.events.on("request:start")`로 옮겨 사이트를 열기 전에 걸고, 사이트 읽기 하나가 잡히는 것(양성 대조)과 그 밖의 주소가 없는 것을 단언한다. 변이 표 9번(밝기 단추를 누르면 `fetch`를 부르는 변이)이 기대대로 빨갰고 4건이 실패했다(손으로 쳤다). 앞 일지가 적은 "처음 그림은 사이트를 불러오는 요청과 같은 때에 그려져 가를 수 없다"는 틀린 설명이었고 시험 머리 주석을 이 사실로 고쳤다.
- **보류(Minor): 낮은 창(대략 790px 미만)에서 `@split:sticky` 칸의 아래쪽이 잘릴 수 있다.** 재 보지 않은 어림이다. 고치려면 임의값 클래스(판정이 막는다)나 안쪽 스크롤(포커스 링이 잘릴 수 있다)과 사진 재측정이 든다. PR 체크리스트의 그 줄에 판정과 고치는 값을 적는다.
- **고쳤다(봇 1회차, claude-review Minor): 밝기 처리기가 불리언을 받아 곧바로 열거로 되돌렸다.** `onDark(dark: boolean)`을 `onBrightness(brightness: "light" | "dark")`로, `pickDark`를 `pickBrightness`로 바꿔 `chooseBrightness`에 값을 그대로 넘긴다(`PreviewPanel`, `PreviewDialog`, `SiteEditor`, `SitePreview.stories.tsx`). 변이 표 9번과 14번의 `old`/`new` 문자열도 새 코드에 맞췄다. `tsc`, eslint, prettier가 깨끗하고 `SitePage.preview.test.tsx` 28건이 통과했다. 변이 9·14·15가 기대대로 빨갰고 `--check`가 16건 모두 원문이 한 번씩 있다고 알렸다(모두 손으로 쳤다). 바로 위의 "남겼다" 중 `onDark` 불리언 항목은 이 고침으로 풀렸다(2회차가 아니라 1회차 반영이다).
- **보류(봇 1회차 Nit): `previewThemeOf`와 `previewScreenOf`가 한 렌더에서 설정을 두 번 읽는다.** 읽는 함수(`readWidgetSettings`)가 순수하고 입력이 작아 비용이 무시할 만하다.
- **보류(Nit 셋):** `pickState`/`pickBrightness`가 렌더 시점의 view를 닫아 쓴다(클릭 하나에 처리기 하나라 실해가 없다), 미리보기 창과 이탈 확인 창이 함께 열리면 Esc 하나에 둘이 닫힌다(그럴 길이 어렵다), 좁은 폭에서 숨긴 칸도 마운트된다(읽기 비용이 작다).
- **디자인 시스템 웹 편집 확인:** `check judge`의 결과가 `clean`, `decide`가 `continue`였다(손으로 쳤다). 이 반영이 화면 코드(`web/apps/widget-admin-ui`)를 건드려 계기 훅이 부른 확인이다.

일지만 바뀐 커밋의 전체 pre-commit이 `apps/portal/server/handler.test.ts` "고지 확인 끝점의 다른 메서드는 405 와 Allow 로 답한다"(DELETE가 405 대신 503, "로그인을 확인하지 못했다(TimeoutError)")로 한 번 더 실패했다(810초, 나머지 검사는 통과). 그 파일만 따로 치면 67건이 4초에 통과했다(손으로 쳤다). 앞 세션 첫 판의 실패와 같은 시험이다. 반영 커밋의 전체 pre-commit은 다음 시도에 모두 통과했다(커밋 `64f4cb6f`, 685초, web-verify에서 같은 시험도 통과). 곧 이 변경 아래 네 번 돌아 두 번 그 시험이 빨갛고 두 번 초록이었다(이 뒤 반영 커밋 `e0edb2db`의 판까지 다섯 번째이고 초록이다). 이 변경은 그 파일을 건드리지 않아, 전체 검사가 겹쳐 도는 부하에서 나는 타임아웃으로 본다(어림이다. 원인은 가르지 않았다. 중재 세션이 그 시험 자체가 문제일 수 있다고 짚었다).

## 둘째 인계(`PR 연 뒤`)

이어받은 세션이 반영 커밋 `64f4cb6f`(전체 pre-commit이 685초에 모두 통과)를 푸시하고 dev로 PR을 열었다(PR 735, 푸시와 `gh pr create`가 성공했다). 컨텍스트가 인계 문턱을 넘어 `PR 연 뒤` 경계에서 새 세션으로 넘긴다. 이 세션의 지시문은 앞 세션의 인계 지시문이고 범위는 "PR과 병합까지"다.

남은 일(순서대로): (1) 푸시 뒤 `@coderabbitai review` 코멘트를 남기고 `mcp__ccd_pr__get_status`로 PR을 묶는다(이 세션은 둘 다 하지 않았다). (2) `merge.md` 2의 봇 회차, 반영. (3) 병합 직전에 `git fetch origin`으로 09가 dev에 들어왔는지 본다(이 세션이 푸시 직전에 본 `git log HEAD..origin/dev`는 비어 있었다). 들어왔으면 등록 화면(`NewSitePage.tsx`)에도 같은 미리보기를 붙이고 티켓의 09 줄과 PR 본문을 고친다. (4) 병합은 `merge.md`의 "워크트리에서 병합할 때"로 사용자에게 묻지 않고 한다. 병합 뒤 일지에 PR 직전 리뷰·회고·다음 절을 마무리한다. 이 일지의 PR 직전 리뷰는 위 "PR 직전 리뷰(CodeRabbit CLI)와 반영" 절이다.

PR 본문은 이미 앞 세션이 정리해 둔 "정직하게 적을 것"(화면 가득의 높이, 닫기 단추, 로그인 시간이 끝남의 줄, 변이 `mode: form.mode` 제외)과 반영한 둘, 보류한 것을 담았다. 보류를 다시 일지 "다음"에 옮길 일은 없다(낮은 창에서의 칸 잘림은 PR 본문의 남긴 위험에 적었고 새 티켓으로 빼지 않았다).

무거운 실행 규약은 위 "인계" 절 그대로다(중재 세션 `local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`에 SendMessage로 슬롯을 청한다). 이 세션이 받은 슬롯 둘은 반납했다. 일지의 이 절과 위 두 절은 아직 커밋하지 않았다. 푸시 전에 같은 브랜치에 커밋한다(푸시는 봇 회차의 반영과 함께 하면 claude-review가 한 번만 돈다).

### 둘째 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/11-preview-beside-the-form.md. 양식 옆의 미리보기 변경이 PR 735로 열렸다(커밋 64f4cb6f까지 푸시했다). 첫 @coderabbitai review, 봇 회차와 반영, 병합까지 잇는다
다음 단계: PR 반영·병합
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/11-preview-beside-the-form.md
브랜치: feature/11-preview-beside-the-form
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-17-1919-preview-beside-the-form.md 의 "둘째 인계(`PR 연 뒤`)" 절과 "인계" 절의 중재 세션 규약
이어받을 상태: 인계: PR 연 뒤. 일지는 docs/journal/2026-12-17-1919-preview-beside-the-form.md 이고 이 일지의 새 절들(인계를 이어받은 세션, PR 직전 리뷰와 반영, 둘째 인계)은 커밋하지 않았다(푸시 전에 같은 브랜치에 커밋한다). PR 735에 @coderabbitai review 코멘트와 mcp__ccd_pr__get_status 묶기는 아직 하지 않았다
확인할 선행 조건: 09(등록 화면)가 dev에 들어왔는지는 병합 직전에 git fetch origin으로 본다(푸시 직전에는 없었다)
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-17T12:51:51Z (둘째 인계, `PR 연 뒤`)
인계 못함 PR 연 뒤: `open_session.ps1`이 같은 폴더 오류("새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다. 보내지 않았다.")로 보내지 않고 멈췄다(`page=` 뒤, 21:52 KST. 앞 세션의 두 번에 이은 세 번째 같은 오류다). 제목을 되돌리고 이 세션에서 위 "둘째 인계" 절의 남은 일을 잇는다. 새 세션 화면에 지시문이 남아 있을 수 있으니 사람이 보내지 말고 지워야 한다(보내면 같은 브랜치의 세션이 둘이 된다).

## 봇 회차와 병합

반영 커밋 `e0edb2db`(전체 pre-commit이 한 번에 모두 통과, 736.7초. 중재 세션 슬롯)를 푸시하고 `@coderabbitai review`를 남겼다. 이 푸시로 돈 검사가 모두 초록이었다(`tools/wait_ci.py 735`, `llm`만 건너뜀).

- claude-review는 이번이 2회차라 Critical·Major만 고치는데 없었다. Minor 하나와 Nit 둘은 모두 보류했다. Minor는 `lib/preview/screen.ts`가 `ConnectedWidget`의 상태별 입력을 손으로 따라 쓴다는 것이다.
- CodeRabbit의 인라인 리뷰는 이 푸시에 이은 14:46Z의 하나뿐이었고(앞 푸시에는 12:50Z의 요약 코멘트만 달렸다) Minor 둘을 냈다. 좁은 폭에서 연 창을 넓힌 뒤 닫으면 포커스가 본문에 남는다는 것과, `SitePreview.stories.tsx`에 문서 다크 스토리가 없다는 것이다. 둘 다 보류했다. 앞의 것은 열린 창을 두고 폭을 바꾸는 드문 길이고, 뒤의 것은 `SitePage.stories.tsx`의 `ChangedDark`가 다크 문서에서 양식 옆 칸까지 그린다(그 파일을 열어 `globals: { mode: "dark" }`를 확인했다. 칸이 그려지는지는 스토리를 열어 보지 않았고 코드로 읽었다).
- 보류 이유를 지적마다 PR 코멘트로 남겼다(코멘트 7809951623).
- 병합 직전 `git fetch origin` 뒤 `git log HEAD..origin/dev`가 비어 09(등록 화면)는 dev에 아직 없었다. 그래서 등록 화면의 미리보기는 09가 붙인다(티켓 09의 26번째 줄이 그렇게 적고 있다).
- 로컬 모델 시험은 해당이 없다. 변경이 `docs/constitution/operations.md`가 적은 범위(`adapters/`, `core/loop.py`·`model.py`·`run.py`, `channel/`, `main.py`, 로컬 모델 시험 자신, `langchain-openai`·`openai`의 판)에 닿지 않는다.
- 병합: `gh pr merge 735 --squash --match-head-commit e0edb2db`, 병합 커밋 `f9c2e24a`(2026-12-17T14:56Z). `git fetch --prune origin`이 `origin/feature/11-preview-beside-the-form`을 걷었고 `git ls-remote --exit-code --heads`가 2로 끝나 원격 브랜치는 없다. 주 체크아웃 미갱신: 루트는 dev.

## 회고

후보 넷, 승인 둘, 기각 둘, 넘김 0. 사용자에게 묻지 않았다.

- **기각: 부하에서만 빨간 `handler.test.ts`.** 이 변경에서 전체 pre-commit이 다섯 번 돌아 두 번(첫 판과 일지만 바꾼 커밋) `apps/portal/server/handler.test.ts`의 "고지 확인 끝점의 다른 메서드는 405 와 Allow 로 답한다"가 503(TimeoutError)으로 빨갰고 따로 돌리면 67건이 4초에 통과했다. 같은 종류는 닫힌 0306이 "사례마다 원인을 갈라 고친다"에서 받아들이는 쪽으로 닫은 것이라 새 사례는 일지에만 적는다(열린 `docs-only-commit-precommit-slow-again`의 승인 줄도 "시간 시험의 몫은 0306이 받아들인 종류라 세지 않고"라고 적는다). 이 파일이 같은 일로 `.scratch/retro-queue/`에 든 적은 없다(`handler.test`로 찾았다).
- **승인, 이미 열린 항목의 3회차: 인계 열기가 폴더 경로를 읽지 못해 네 번 멈췄다.** 사건: `tools/open_session.ps1`이 이 브랜치에서 11:34Z, 11:40Z, 12:51Z에, 병합 뒤 다음 세션(09)을 열 때 15:03Z(2026-12-18 00:03 KST)에 같은 문구("새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다")로 보내기 전에 멈췄다. 처방은 열린 `open-session-folder-path-not-read`의 것이다(고침이라 사건 하나로 반영한다). 그 항목의 승인 줄에 3회차를 더했다. PR 734(portal-login 명세 검토)가 같은 항목에 같은 날 17:15의 사건을 2회차로 더했으므로 이 일지의 사건이 그 다음이다. 두 PR이 같은 줄을 고쳐(`sibling_overlap`가 알렸다) 734가 먼저 병합된 뒤 이 PR이 충돌했고, `origin/dev`를 이 브랜치에 병합하며 그 2회차 표기 위에 3회차를 얹어 풀었다.
- **승인, 새 항목: 감시가 요청을 하나도 보지 못하는 시험이 통과했다.** 사건: `SitePage.preview.test.tsx`의 "서버에 아무것도 묻지 않는다"가 `vi.spyOn(globalThis, "fetch")`를 썼는데 `openapi-fetch`가 클라이언트를 만들 때 `fetch`를 쥐어 스파이는 처음부터 아무것도 보지 못했다. 아무 일이 없어도 통과했고, 셀프 리뷰의 두 축은 이것을 보지 못했다. PR 직전 리뷰(CodeRabbit CLI 서브에이전트)가 낸 다른 지적("처음 그림을 못 잰다")을 고치려 스파이에 "사이트 읽기가 잡힌다"는 양성 대조를 붙이자 0으로 빨개서 드러났다. 층: `CODING_STANDARDS.md`의 판단 기준 한 줄이 후보다. 요청을 스파이로 지켜보는 시험이 "감시가 실제 요청 하나를 본다"는 양성 대조를 하는지는 문법이 정하지 않아 린터가 판정하지 못한다. 같은 이름의 `CLAUDE.md` 환경 함정 줄("검사 도구가 내가 생각하는 것을 실제로 봤는지")은 검사 도구를 말하고 시험 안의 감시는 말하지 않는다. 더하는 것이라 회차를 센다. 새 항목 `test-spy-without-positive-control`(1회차)을 대기열에 썼다.
- **기각: 이름을 바꾼 뒤 변이 표의 원문이 어긋난다.** `onDark`를 `onBrightness`로 바꾸자 표 두 변이의 `old` 문자열이 옛 코드를 가리켰다. 이 자리는 `tools/mutate.py --check`와 pre-commit의 `mutation tables`(`--staged`)가 "원문이 정확히 한 번 있는지"를 이미 판정한다. 이 세션은 `--check`를 먼저 쳐 그 판정을 받았다.

## 다음

다음 작업: `.scratch/portal-admin/issues/09-site-register-and-delete.md`(`ready-for-agent`, 막는 티켓 06·08이 모두 done). 이 PR이 병합되어 `PreviewPanel`·`PreviewDialog`·`previewScreenOf`·`chooseBrightness`가 dev에 있다. 09의 수용 기준 한 줄(26번째)이 등록 화면에도 같은 미리보기를 붙이라고 한다. 비운 칸마다 위젯의 기본값으로 그리고, 위젯의 이름과 에이전트가 모두 비어 있으면 위젯 머리에 흐린 "위젯의 이름"을 둔다.

뒤로 넘긴 일(PR 735 코멘트 7809951623과 이 일지의 보류가 원천):

- **미리보기의 입력 짓기를 위젯 쪽과 공유한다.** `lib/preview/screen.ts`의 `loginViewOf`와 `previewScreenOf`가 `ConnectedWidget`의 상태별 입력을 손으로 따라 쓴다(claude-review Minor). 위젯 규칙이 바뀌면 미리보기가 조용히 어긋난다. 입력을 짓는 순수 함수를 `@agent-os/widget-ui`로 옮겨 두 앱이 쓰는 후속 티켓 감이다. 새 티켓은 아직 쓰지 않았다.
- **좁은 폭 창의 포커스.** 미리보기 창을 연 채 폭을 넓혀 머리 단추가 숨은 뒤 창을 닫으면 포커스가 문서 본문에 남는다(CodeRabbit Minor). `Dialog`의 닫을 때 포커스 규칙과 `SiteEditor`가 걸린다. 사례와 변이를 붙여야 한다.
- **디자인과 다른 두 곳.** "화면 가득"은 폭만 채우고 위젯 틀 높이는 520px(넓은 폭의 칸과 같다), 닫기는 제목 줄의 X 대신 아래 "닫기" 단추다(위 셀프 리뷰 절의 남긴 것).
- **낮은 창에서 `@split:sticky` 칸의 아래쪽이 잘릴 수 있다**(대략 790px 미만, 재지 않은 어림이다).

### 다음 세션 지시문(09)

```
다음 작업: .scratch/portal-admin/issues/09-site-register-and-delete.md. 사이트를 등록하고 지우는 화면을 더한다. 등록 화면의 양식 옆에도 11이 만든 미리보기를 붙인다(수용 기준 26번째 줄)
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 09-site-register-and-delete)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
시작 프롬프트: /implement .scratch/portal-admin/issues/09-site-register-and-delete.md
브랜치: feature/09-site-register-and-delete
모델: Sonnet 5.5 / high
읽을 것: 병합된 PR 735(병합 커밋 f9c2e24a)의 SiteEditor.tsx, PreviewPanel.tsx, PreviewDialog.tsx와 lib/preview/
이어받을 상태: PR 735가 병합됐다. 위 뒤로 넘긴 일은 이 티켓의 수용 기준이 아니라 하지 않는다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-18T00:03(KST). `open_session.ps1`이 `fired=`와 `page=` 뒤 같은 폴더 오류("새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다. 보내지 않았다.")로 멈췄다(위 회고의 넷째). 지시문은 보내지 않은 채 새 세션 화면에 남았고 모델은 고르지 않았다. 같은 파일로 다시 돌리지 않았다. 사람이 그 화면의 환경에서 폴더가 `agent`인 환경을 고르고 모델을 Sonnet 5.5 / high로 맞춰 보내거나, 지워도 된다(보내면 09의 세션이 하나 생긴다).

이 일지의 회고가 대기열에 쓴 것: `test-spy-without-positive-control`(새, 1회차), `open-session-folder-path-not-read`(3회차). 일지 마무리(이 절들)는 병합 뒤라 별도 PR(`chore/portal-admin-11-journal-close`, PR 736)로 싣는다.

## 이 일지 마무리 PR(736)의 리뷰

- **PR 직전 리뷰(CodeRabbit CLI 0.7.5).** PR을 연 뒤에 돌렸다(푸시 전에 돌리지 못했다). 지적 0건. 서브에이전트가 낸 Minor 하나(일지가 PR 734를 "열린 PR"이라 적은 서술이 낡았다)는 `origin/dev` 병합(`c54e78f6`)이 고쳤다. Nit 하나("한 세션의 연속 사건은 한 회차로 센다"는 구절이 없다)는 보류했다. 항목 본문이 네 시각을 모두 적어 판정이 바뀌지 않고, 구절을 붙이면 전체 pre-commit이 한 번 더 든다. 결과는 PR 코멘트 7811160322에 남겼다.
- **셀프 리뷰(`/code-review`, base `7245b600`, 파일 3, 커밋 2, 미추적 임시 파일 셋은 대상이 아니다).** 표준 축은 Critical·Major 0건이었고 판단 항목 셋을 냈다. 명세 축은 빠진 것 하나, 틀린 것 둘, 범위 넘침 0건이었다. 고친 것 넷: (1) 09 지시문의 "확인할 선행 조건"에 `directive.md` 6항이 적으라는 병합 방법 문장이 빠져 있었다. (2) 회고가 전체 pre-commit을 "세 번 돌아 두 번"이라 적었으나 이 브랜치에서는 다섯 번 돌아 두 번 빨갰다(105행도 같은 어긋남이라 함께 고쳤다). (3) 봇 회차 절의 CodeRabbit "수동 요청 필요" 인용은 PR 코멘트에서 근거를 찾지 못해 확인된 사실(12:50Z 요약 코멘트와 14:46Z 인라인 리뷰 하나)로 바꿨다. (4) 대기열 3회차 문장과 일지가 `Z`와 KST를 한 문장에 섞어 써서 넷째 멈춤을 `15:03Z(2026-12-18 00:03 KST)`로 맞췄다.
- **남긴 것.** 대기열 항목과 일지 회고가 같은 사건을 두 번 적는다(표준 축, 반복). 앞선 항목 파일들도 사건 단락을 싣는 모양이라 이번에는 그대로 둔다. "양성 대조"는 한 줄 후보 문장이 풀이를 이미 담아 따로 풀지 않았다. 둘 다 Nit다. 표준 축이 기존 본문의 "닫힌 0387"을 틀렸다고 짚었으나(0387의 상태 줄이 "만료 2026-11-04"), `queue_open_rows.py --search 0387`이 그 항목을 닫힘으로 센다(만료도 닫힌 것에 든다). 틀린 지적이라 고치지 않았다.
- **다시 돌린 것.** 문서만 바뀐 커밋이라 전체 pre-commit이 검증 명령 다섯을 갈음한다(커밋 뒤 PR 본문에 결과를 적는다).