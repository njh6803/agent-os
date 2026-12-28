// 새 창의 페이지가 뜨자마자 창을 닫으려 한다(portal-login 명세 "새 창의 페이지 셋"). 페이지 스크립트처럼 번들 없이 브라우저가 읽는 고전
// 스크립트라 import 가 없다. 인라인 스크립트를 막는 CSP 라 파일로 낸다. 브라우저가 닫기를 거절하면 페이지의 "이 창을 닫고 …" 글이
// 남는다. 거절을 본 것은 페이지가 열지 않았고 방문 기록이 둘인 탭이며, `window.open` 이나 `rel="noopener"` 링크로
// 연 창은 닫혔다(`.scratch/portal-login/probes/browser_flow/README.md`).

window.close();
