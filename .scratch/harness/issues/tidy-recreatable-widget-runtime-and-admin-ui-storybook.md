# tidy-recreatable-widget-runtime-and-admin-ui-storybook: 정리 도구가 위젯의 값 파일과 위젯 관리 화면의 Storybook 빌드를 다시 만들 수 있는 것으로 본다

**What to build:** 2026-12-22에 주 체크아웃에서 `/tidy-checkouts`를 돌리니 워크트리 51개 가운데 25개가 무시된 파일 두 자리 때문에 남았다(`uv run python tools/tidy_checkouts.py judge`를 손으로 돌려 봤다. 21개는 `web/apps/widget/public/runtime.json`, 5개는 `web/apps/widget-admin-ui/storybook-static/`이고 하나는 둘 다였다). 두 자리 모두 루트 `.gitignore`가 앵커를 붙여 무시하는 산출물인데 `tools/tidy_checkouts.py`의 `RECREATABLE_PATHS`에 빠져 있다. 같은 종류의 자리(위젯의 `element.js`와 `fonts/`, 위젯과 관리 화면의 `storybook-static/`)는 이미 그 목록에 있다.

- `web/apps/widget/public/runtime.json`은 위젯을 `dev`나 `start`로 띄울 때마다 시작 래퍼가 사이트 파일에서 두 값만 뽑아 새로 쓰는 값 파일이다(`web/apps/widget/tools/runtime.ts`의 `writeRuntimeValues`를 읽었다). 사람이 고쳐 두는 파일이 아니고 다음에 띄우면 덮어쓴다.
- `web/apps/widget-admin-ui/storybook-static/`은 그 앱의 `build-storybook`(`storybook build`)이 짓는 정적 빌드다(`web/apps/widget-admin-ui/package.json`을 읽었다). 위젯 관리 화면 사진 비교의 입력이다.

두 자리를 `RECREATABLE_PATHS`에 더한다. 지우는 길을 넓히는 고침이라, 커밋 전에 임시 저장소에서 그 판정을 깨려는 입력으로 반박해 본다(`.claude/rules/tools.md`). 프로브의 출력 폴더(`.scratch/**/probes/**/out/`) 때문에 남은 워크트리 넷은 다루지 않는다. 그 출력은 다시 돌리면 값이 달라질 수 있는 측정 결과다.

**대기열:** 없음

**Status:** done

## 수용 기준

- [x] `judge`가 그 두 자리만 무시된 것으로 든 병합된 워크트리를 `지운다`로 내고, `remove`가 그 워크트리를 지운다
- [x] 등록 없는 폴더의 판정도 같은 두 자리를 다시 만들 수 있는 것으로 본다
- [x] 자리째로 본다. 다른 앱의 같은 이름(`web/apps/admin/public/runtime.json`), 루트의 `runtime.json`, 같은 자리의 다른 종류(폴더 `runtime.json/`, 파일 `storybook-static`)는 다시 만들 수 없는 것으로 남는다
- [x] 반박 시험: 그 자리 옆의 커밋하지 않은 파일, 끝에 점이 붙은 이웃 이름, 그 자리에 놓인 링크와 그 안의 링크, 그 자리 안의 추적 파일이 있을 때 지우는 길이 커밋에 없는 것과 링크 바깥의 파일을 지우지 않는다
- [x] 검증 명령이 모두 초록이다

**확인하지 못한 것:** 바꾼 도구의 `judge`를 이 저장소에서 실제로 돌려 두 자리 때문에 남던 워크트리의 판정이 바뀌는 것을 보는 일. 이 일을 한 세션은 워크트리 세션이라 도구가 종료 2로 거부하고(`주 체크아웃 세션에서 돈다`), 앱의 가드가 다른 워크트리의 `git -C <경로> status`도 거부한다. 2026-12-22의 `judge`가 그 스물다섯 워크트리에 찍은 까닭은 이 두 자리뿐이었으므로 판정 2는 지날 것으로 보지만, 그 뒤의 판정 3(쥔 프로세스)까지 지나 `지운다`로 나오는지는 병합 뒤 주 체크아웃 세션의 `/tidy-checkouts`가 본다. 시험의 리눅스 갈래(심볼릭 링크를 git 이 어떻게 찍는지)는 이 PC에서 돌리지 못했고 CI가 본다.
