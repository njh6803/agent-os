# widget-test-page-term-leftovers: 살아 있는 코드와 문서에 남은 옛 이름 "위젯 미리보기 페이지"를 "위젯 테스트 페이지"로 바꾼다

**What to build:** 용어집(`CONTEXT.md`)은 2026-11-16에 이 페이지(`web/apps/portal/`)의 이름을 "위젯 테스트 페이지"로 정했다. 그런데 옛 이름 "위젯 미리보기 페이지"가 살아 있는 코드와 문서 63파일 135줄에 남아 있다(기준 커밋 `d9aec831d`에서 일지, `.scratch/`, `docs/adr/`, 용어집의 "피할 말" 두 줄을 뺀 `git grep -c` 합계). 그 가운데 절반이 넘는 줄이 portal-admin 티켓이 고칠 파일(위젯 테스트 페이지 앱, e2e 준비, 단독 배포 파일)이다. portal-admin 계획은 이를 약 4분의 3으로 적었으나 셀프 리뷰가 다시 세니 이 변경이 바꾼 144줄 가운데 85줄(약 59%)이었다. 이름만 바꾸는 chore이고 동작도 코드 이름도 바꾸지 않는다. portal-admin 티켓보다 먼저 병합해, 그 티켓 PR에 이름 바꾸기가 섞이지 않게 한다.

바꾸는 길은 `.scratch/harness/issues/rename-portal-to-widget-preview.md`가 간 길과 같다. 조사가 붙는 자리(`위젯 미리보기 페이지를`, `위젯 미리보기 페이지의`)는 끝 글자가 같아 그대로 맞는다. 줄이 바뀌며 갈라진 꼴(`위젯` 끝에서 줄을 바꾸고 다음 줄의 `//`·`*`·`#` 머리표 뒤에 `미리보기 페이지`가 오는 꼴)과 밑줄 꼴(시험 함수 이름의 `위젯_미리보기_페이지`)은 `git grep`이 못 잡으니 파이썬 정규식으로 따로 훑는다. 화면에 찍히는 글을 바꾸면 그 글을 맞대는 시험도 같은 글로 바꾼다.

**바꾸는 것.** 추적 파일 가운데 `docs/journal/`, `docs/adr/`, `.scratch/` 바깥의 모든 옛 이름(위 꼴 셋 포함)이다. 대기열 항목이 센 범위와 같다.

**바꾸지 않는 것.**
- 코드 이름 `portal`과 경로 `/portal/`, 패키지 이름 `@agent-os/portal`, 마커 `llm_portal`, CI 잡 `e2e-portal`
- 용어집 `CONTEXT.md`의 "피할 말" 두 줄(옛 이름을 적는 것이 그 줄의 일이다)
- 일지, ADR 본문과 색인, `.scratch/` 전체(기능 계획, 명세, 티켓, 프로브, 디자인), 이 티켓과 대기열 항목. 기록이라 옛 말이 남는다. 다만 프로브의 변이 표 `-t` 필터(`.scratch/pilot-portal/probes/page_and_static_mutations.toml`의 둘)와 카나리아 명세의 `expect`(`.scratch/web-widget/probes/canary/`의 둘)는 바뀐 시험 이름과 규칙 문장을 맞대므로 새 이름으로 고쳤다. 열린 기능(portal-admin 등)의 명세와 계획은 ADR 결정 제목을 따옴표로 인용하고 "옛 이름"을 말로 설명하는 문장도 있어, 기계적으로 바꾸면 인용이 ADR 본문과 어긋나고 뜻이 뒤집힌다. 그 기능을 여는 세션이 자기 파일을 고칠 때 새 이름으로 맞춘다. 옛 이름을 쓴 ADR에 이력 한 줄을 다는 일도 하지 않는다. 용어집의 "피할 말"이 새 이름과의 대응을 이미 알리고, 이 일은 결정을 바꾸지 않는 이름 정리라서다

**대기열:** widget-test-page-term-leftovers-before-portal-admin

**Status:** done

## 수용 기준

- [x] 위 "바꾸는 것"의 범위에서 `위젯 미리보기 페이지`(갈라진 꼴과 밑줄 꼴 포함)의 잔존이 0이다. 잔존 확인은 `git grep`과 파이썬 정규식으로 손으로 쳤다. 용어집의 "피할 말" 두 줄과 이 티켓은 뺀다
- [x] 화면에 찍히는 글을 바꾼 곳은 그 글을 맞대는 시험도 같은 글로 바뀌었다
- [x] 변이 표의 시험 이름 필터(`-t`)가 바뀐 시험 이름과 맞는다(`tools/mutate.py --check`)
- [x] 카나리아 명세의 기대 문장이 바뀐 규칙 문장과 맞는다(`tools/canary.py --shape`)
- [x] 이 티켓의 대기열 항목 `widget-test-page-term-leftovers-before-portal-admin`을 닫았다. `.scratch/plan.md`는 기능 계획과 티켓 상태가 바뀌지 않아 다시 만들 필요가 없는지 `tools/plan_table.py`로 확인했다
- [x] 이름의 글자 수가 달라져 줄바꿈이 어긋난 파이썬 줄이 없어 `ruff check`와 `ruff format --check`가 초록이다(새 이름이 한 글자 짧아 100칸을 넘는 줄은 생기지 않는다)
- [x] 검증 명령이 모두 초록이다
