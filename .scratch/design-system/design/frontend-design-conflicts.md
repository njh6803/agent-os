# frontend-design과 저장소 규칙이 부딪친 자리

`/ui-design`이 화면을 그리며 부른 `frontend-design` 스킬이 권한 것과 저장소 규칙(`.claude/rules/web-design.md`, 디자인 시스템의 토큰, `CONTEXT.md`의 용어)이 부딪치면, 그 화면은 저장소 규칙을 따르고 여기에 한 줄을 적는다(ADR 0033 이력 2026-10-20 "하네스가 스킬을 부르는 자리를 감사하고, 설명에만 기대던 계기를 하네스로 옮긴다"). 줄은 그 화면을 그린 세션이 `/ui-design` 4단계에서 적는다.

디자인 시스템을 다시 탐색하는 세션은 이 표를 먼저 읽고, 같은 축에서 되풀이해 부딪친 규칙을 그때 고칠지 사람에게 묻는다(`refresh-prompt.md` 머리). 디자인 규칙이 낡았다는 신호를 다시 볼 자리라서 일지가 아니라 이 폴더에 둔다.

| 날짜 | 기능과 화면 | frontend-design이 권한 것 | 따른 저장소 규칙(파일과 줄) |
|---|---|---|---|
| 2026-10-22 | admin-style 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9·23행) |
| 2026-10-22 | admin-style 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-10-22 | admin-style 실행 목록, 실행 하나 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 실행 ID와 시각은 고정폭 칸이고 도구 이름과 인자는 글자 그대로 고정폭이다(`.claude/rules/web-design.md` 50행, `.scratch/admin-style/design/screens-prompt.md` 28행) |
| 2026-10-22 | admin-style 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-10-23 | web-widget 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행) |
| 2026-10-23 | web-widget 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-10-23 | web-widget 대화, 승인 묻기, 실패 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 도구 이름과 인자는 글자 그대로 고정폭이다(`.claude/rules/web-design.md` 50행). 실패 알림의 실행 식별자도 고정폭이다(`.scratch/web-widget/design/screens-prompt.md` "2. UI mockups") |
| 2026-10-23 | web-widget 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-09 | pilot-portal 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행) |
| 2026-11-09 | pilot-portal 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-11-09 | pilot-portal 모든 화면 | 페이지를 그 주제의 가장 특징적인 것(히어로)으로 열고, 대담함을 한 곳에 쓴다 | 페이지는 위젯을 받쳐 주는 평평한 바탕이고 떠 있는 것은 위젯 자리 하나다(`.claude/rules/web-design.md` 43행, `.scratch/pilot-portal/design/screens-prompt.md` "2. 완성 화면"의 시각 방향) |
| 2026-11-09 | pilot-portal 모든 화면 | 페이지를 열 때의 연출 움직임 한 번으로 시선을 끈다 | 움직임은 디자인 시스템의 도는 표시 하나이고 움직임 줄이기에서 멈춘다(`.claude/rules/web-design.md` 28행, `.scratch/pilot-portal/design/screens-prompt.md`의 시각 방향) |
| 2026-11-09 | pilot-portal 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-10 | answer-markdown 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행) |
| 2026-11-10 | answer-markdown 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓰고, 제목 글자를 디자인의 적극적인 요소로 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다"). 출력 안 제목의 크기는 갈래 1로 사람이 고른다(`.scratch/answer-markdown/design/screens-prompt.md` "1. 고를 갈래") |
| 2026-11-10 | answer-markdown 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-13 | portal-login 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행) |
| 2026-11-13 | portal-login 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-11-13 | portal-login 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-15 | widget-login-state 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행). 형광 점만 앞선 탐색에서 사람이 고른 예외이고 명세가 정한다(`.scratch/widget-login-state/design/screens-prompt.md` "1. 고를 갈래") |
| 2026-11-15 | widget-login-state 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-11-15 | widget-login-state 고지 전문의 펼침, 덮개 | 사람의 동작에 답하는 움직임(펼침, 확인)은 무엇이 바뀌었는지 보여 주니 쓴다 | 움직임은 디자인 시스템의 도는 표시 하나이고 움직임 줄이기에서 멈춘다(`.claude/rules/web-design.md` 28행, `.scratch/widget-login-state/design/screens-prompt.md` "2. 완성 화면"의 시각 방향) |
| 2026-11-15 | widget-login-state 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-15 | admin-login 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행) |
| 2026-11-15 | admin-login 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-11-15 | admin-login 계정 관리, 대화 화면 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 계정 이름, 실행 ID, 시각은 고정폭 칸이고(`.scratch/admin-login/design/screens-prompt.md` 47행) 도구 이름과 인자는 글자 그대로 고정폭이다(`.claude/rules/web-design.md` 50행) |
| 2026-11-15 | admin-login 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-16 | widget-login-state 예시 질문, 문의 링크, 스위치를 숨긴 위젯 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행). 형광 점만 앞선 탐색에서 사람이 고른 예외다(`.scratch/widget-login-state/design/settings-additions-prompt.md` "1. 고를 갈래") |
| 2026-11-16 | widget-login-state 예시 질문, 문의 링크, 스위치를 숨긴 위젯 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-11-16 | widget-login-state 예시 질문을 누른 뒤 | 사람의 동작에 답하는 움직임(누른 질문이 대화로 옮겨 가는 것)은 무엇이 바뀌었는지 보여 주니 쓴다 | 움직임은 디자인 시스템의 도는 표시 하나이고 움직임 줄이기에서 멈춘다(`.claude/rules/web-design.md` 28행, `.scratch/widget-login-state/design/settings-additions-prompt.md` "2. 완성 화면"의 시각 방향) |
| 2026-11-16 | widget-login-state 예시 질문, 문의 링크, 스위치를 숨긴 위젯 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-11-16 | portal-admin 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9행과 23행) |
| 2026-11-16 | portal-admin 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-11-16 | portal-admin 사이트 목록, 사이트 하나, 계정 메뉴, 운영자로 들어온 뒤 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 사이트 이름, 에이전트 이름, 발급자, 주소, 계정 이름, 시각은 고정폭이고(`.scratch/portal-admin/design/screens-prompt.md` 54행) 도구 이름과 인자는 글자 그대로 고정폭이다(`.claude/rules/web-design.md` 50행) |
| 2026-11-16 | portal-admin 모든 화면 | 한 곳에 대담하게 힘을 주고 이 브리프만의 겉모습을 짓는다 | 위젯 관리 화면은 디자인 시스템 패키지의 부품을 쓴다(ADR 0064 결정 "위젯 관리 화면"). 틀과 겉모습은 확정한 관리 화면과 같다(`.scratch/portal-admin/design/screens-prompt.md` 9행) |
| 2026-11-16 | portal-admin 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-12-01 | ops-backup-upgrade 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 9·23행) |
| 2026-12-01 | ops-backup-upgrade 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-12-01 | ops-backup-upgrade 백업 예약, 백업 목록, 예약 생성 창 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 시각, cron 표현식, 크기는 고정폭이다(`.scratch/ops-backup-upgrade/design/screens-prompt.md` 57행, 확정한 관리 화면의 표와 같다) |
| 2026-12-01 | ops-backup-upgrade 모든 화면 | 한 곳에 대담하게 힘을 주고 이 브리프만의 겉모습을 짓는다 | 틀과 겉모습은 확정한 관리 화면 그대로이고 새 화면의 배치와 문구에만 손을 댄다(`.scratch/ops-backup-upgrade/design/screens-prompt.md` 7·26행) |
| 2026-12-01 | ops-backup-upgrade 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-12-23 | portal-login-admin 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md`의 "클래스는 쓰임새 토큰과 공통 크기의 유틸리티만 쓴다" 줄) |
| 2026-12-23 | portal-login-admin 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-12-23 | portal-login-admin 목록, 로그인 서버 하나, 확인 창 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 이름, 주소, 식별자, 시각은 고정폭이다(`.scratch/portal-login-admin/design/screens-prompt.md`의 "지킬 것", 확정한 위젯 관리 화면과 같다) |
| 2026-12-23 | portal-login-admin 모든 화면 | 한 곳에 대담하게 힘을 주고 이 브리프만의 겉모습을 짓는다 | 틀과 겉모습은 확정한 위젯 관리 화면 그대로 두고(`.scratch/portal-login-admin/design/screens-prompt.md`의 "근거"), `frontend-design`은 새 화면의 배치와 문구 다듬기에만 쓴다(`.claude/skills/ui-design/SKILL.md` 4단계) |
| 2026-12-23 | portal-login-admin 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 5단계, Design 형식 지침) |
| 2026-12-23 | answer-eval 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 10·24행) |
| 2026-12-23 | answer-eval 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-12-23 | answer-eval 목록, 결과, 판정, 시작 창 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 시각, 항목 번호, 숫자, 도구 이름은 고정폭이다(`.scratch/answer-eval/design/screens-prompt.md`의 "배치와 밀도"와 "지켜 줄 것", 확정한 관리 화면의 표와 같다) |
| 2026-12-23 | answer-eval 모든 화면 | 한 곳에 대담하게 힘을 주고 이 브리프만의 겉모습을 짓는다 | 틀과 겉모습은 확정한 관리 화면 그대로이고 새 화면의 배치와 문구에만 손을 댄다(`.scratch/answer-eval/design/screens-prompt.md` 머리) |
| 2026-12-23 | answer-eval 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 23행, Design 형식 지침) |
| 2026-12-28 | step-up-login 모든 화면 | 브리프에 맞춰 기본 팔레트를 이름 붙인 hex 4~6개로 새로 짓는다 | 색은 쓰임새 토큰만 쓰고 값은 디자인 토큰 CSS 한 자리에 있다(`.claude/rules/web-design.md` 10·24행) |
| 2026-12-28 | step-up-login 모든 화면 | 늘 쓰는 기본 글꼴 대신 이 브리프에 맞춰 고른 서체를 쓴다 | 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다(ADR 0026 이력 2026-10-12 "테마는 넷이고 색만 바꾸며, 글꼴은 모든 테마가 Noto Sans KR과 Noto Sans Mono를 쓴다") |
| 2026-12-28 | step-up-login 관리 화면 셋 | 작은 데이터 라벨에 고정폭을 쓰는 것은 생성물의 흔한 표지이니 고른 뒤에만 쓴다 | 나눔 줄의 주체 이름, 실행 식별자, 시각은 고정폭이다(`.scratch/step-up-login/design/screens-prompt.md`의 "지킬 것". 실행 식별자와 시각은 확정한 관리 화면과 같다) |
| 2026-12-28 | step-up-login 모든 화면 | 한 곳에 대담하게 힘을 주고 이 브리프만의 겉모습을 짓는다 | 틀과 겉모습은 확정한 위젯과 관리 화면과 지금 코드 그대로 두고(`.scratch/step-up-login/design/screens-prompt.md`의 "근거"), `frontend-design`은 새 안내의 배치와 문구 다듬기에만 쓴다(`.claude/skills/ui-design/SKILL.md` 4단계) |
| 2026-12-28 | step-up-login 모든 화면 | 그리면서 화면을 찍어 보고 고친다 | 찍어 보거나 렌더해 확인하는 일은 사람이 청할 때만 한다(`.claude/skills/ui-design/SKILL.md` 5단계, Design 형식 지침) |
