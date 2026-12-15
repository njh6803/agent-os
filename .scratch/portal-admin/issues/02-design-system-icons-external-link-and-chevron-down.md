# 02: 디자인 시스템에 아이콘 둘(external-link, chevron-down)을 더한다

**What to build:** 디자인 시스템 패키지(`web/packages/ui`, 모든 웹 앱이 함께 쓰는 화면 부품 묶음)의 아이콘에 external-link(새 탭으로 여는 링크 뒤에 붙는 화살표 상자)와 chevron-down(아래로 열리는 고르기의 꺾쇠)을 더한다. 아이콘은 스물여섯에서 스물여덟이 된다. 위젯 관리 화면의 "테스트" 링크와 "관리 화면에서 로그인" 단추가 external-link를 쓴다.

화면이 디자인 시스템의 아이콘 이름 밖에서 직접 그린 셋 가운데, chevrons-up-down은 admin-login이 이미 더해 두었다(검토 때 스물여섯, 명세 "새 아이콘 셋"). 그래서 이 티켓이 더하는 것은 둘이다.

근거는 명세 `.scratch/portal-admin/spec.md`의 "새 아이콘 셋"이다. 사용자가 "셋 다 더하기"를 골랐다(일지 2026-11-16-1705).

**Blocked by:** None (can start immediately)

**Status:** done

- [x] 두 아이콘의 모양은 다른 아이콘과 같은 Lucide의 것이고 크기와 선의 굵기도 같다(`.claude/rules/web-design.md`)
- [x] 아이콘의 수를 세는 스토리 시험(`web/packages/ui/src/components/atoms/Icon.stories.tsx`)이 스물여덟을 센다
- [x] 아이콘 전체를 찍은 사진 비교의 기준 그림을 새로 찍는다(`pnpm -C web visual`, Docker). `visual:update`로 `AllNames`·`AllNamesDark`의 여섯 장만 바뀌었다. 여섯 장은 해시로 세면 그림이 둘(라이트 둘, 다크 넷)이고, 에이전트가 그 둘을 열어 두 아이콘이 `loader-circle` 다음 줄에 더해져 이웃과 크기와 선 굵기가 같아 보이는 것을 보았다
- [x] 더한 뒤 `/sync-design-system 올리기`로 디자인 시스템 아티팩트에 올린다. 올리기는 이 PR이 병합된 뒤 `origin/dev`에서 한다고 `upload.md` 1이 정한다. 병합 커밋 `0cc7ca236`에서 올렸다(2026-12-15, 아티팩트 판 53). 보낸 파일은 `_ds_bundle.js`, `components/bundle.js`, `components/Icon/README.md`, `components/Icon/preview.html`과 색인·기록 둘이고, 보낸 뒤 확인이 `clean`이다. 사람이 사진을 확인했고, 아티팩트의 컴포넌트 절에서 카드가 모두 그려지고 잘리지 않는 것을 에이전트가 보았다. 출력 경로 목록은 이전과 같아 `previous-output.json`은 바꾸지 않았다
- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다. `packages/ui`를 건드렸으므로 사진 비교 셋(`pnpm -C web visual`, `visual:widget`, `visual:admin`)을 Docker로 친다. 셋 모두 정답을 쓰지 않는 비교로 통과했다(144, 112, 248개). 러너(`run_checks.py`)의 pytest에서 세 시험이 실패했고 같은 셋을 단독으로 다시 치자 통과했다. 부하 탓이라는 설명은 어림이다(PR 본문에 적는다)
