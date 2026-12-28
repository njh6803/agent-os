# negative-count-assertion-without-wait: **"다시 읽지 않는다"를 요청 수로 지키는 시험이 읽기가 나갈 틈을 주지 않고 세어, 다시 읽는 코드도 통과했다**

**상태:** 열림
**어디로:** `CODING_STANDARDS.md`(다섯 번째 반복에서 retro가 더할 때): 일어나지 않아야 할 요청을 세는 시험은 그 요청이 나갈 수 있는 때가 지난 뒤에 센다
**승인:** 자체 승인 2026-12-28, 1회차, 일지 2026-12-28-0546-earlier-runs-reread-after-send.md. ADR 불필요

`ConversationPage.write.test.tsx`의 "끝난 대화는 끝 실행에서 이어 가고 앞 실행을 다시 읽지 않는다"가 화면의 버그를 가렸고, 부하가 걸려 늦게 센 회차(CI, 부하를 준 로컬 반복)에서만 빨갰다. 그 항목은 `continued-chat-test-reads-earlier-run-twice`다.

그 시험은 지금 화면에 답이 선 뒤 0.5초를 기다리고 센다. 앞 실행의 열쇠는 `readTrace`와 `onSettled`가 끝나야 바뀌므로, 그 처리가 0.5초를 넘기면 다시 읽는 코드도 지날 수 있다(PR #799의 CodeRabbit Minor, 그 PR에서는 고치지 않았다). 그 시험을 다음에 고칠 때는 보내기가 끝난 상태를 기다린 뒤에 틈을 준다.
