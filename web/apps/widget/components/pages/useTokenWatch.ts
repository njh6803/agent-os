// 위젯이 뜰 때 한 번, 사람이 다른 창에 다녀왔다는 신호가 올 때마다 사이트에 토큰을 묻고 그 답을 넘긴다(widget-login-state
// 명세 "새 창 로그인과 돌아온 신호"). 신호는 셋이고 그중 먼저 오는 것에 묻는다.
//
// - `visibilitychange`: 문서가 다시 보이게 되었을 때(가려질 때는 묻지 않는다).
// - `focus`: 창이 포커스를 받았을 때.
// - `pageshow`: 되살아난 페이지(`persisted`)일 때. 처음 뜬 것은 뜰 때의 물음이 맡는다.
//
// 신호가 몰려도 이 훅은 걸러 내지 않는다. 묻는 중인 물음이 있으면 보관소(lib/keeper)가 그 답을 함께 쓰게 하므로 사이트에는
// 한 번만 간다. 길이 바뀌거나 위젯이 걷히면 듣기를 멈추고, 그때 아직 오지 않은 답은 버린다. 답을 요청이 함께 썼으면(`claimed`)
// 요청 쪽이 이미 견주었으므로 여기서는 다루지 않는다.

import type { TokenAnswer } from "@agent-os/widget-ui";
import { useCallback, useEffect, useRef } from "react";
import type { Connection } from "../../lib/connection";

/**
 * `onAnswer` 는 요청이 함께 쓰지 않은 답을 받는다. 렌더마다 바뀌어도 듣기는 다시 서지 않는다. 돌려주는 함수는 같은 물음을
 * 사람의 동작이 부르는 길이다(연 로그인 창이 닫혔을 때, 질문을 보낼 수 없는 화면에서 위젯 안을 눌렀을 때). 길이 바뀌면
 * 함수도 바뀐다.
 */
export function useTokenWatch(
  connection: Connection | null,
  onAnswer: (answer: TokenAnswer) => void,
): () => void {
  const latest = useRef(onAnswer);
  // 듣고 있는 길. 길이 바뀌거나 위젯이 걷히면 앞 길에 물은 답은 버린다.
  const live = useRef<Connection | null>(null);
  useEffect(() => {
    latest.current = onAnswer;
  });

  const check = useCallback(() => {
    if (connection === null) {
      return;
    }
    void connection.check().then(({ answer, claimed }) => {
      if (live.current === connection && !claimed) {
        latest.current(answer);
      }
    });
  }, [connection]);

  useEffect(() => {
    if (connection === null) {
      return;
    }
    live.current = connection;
    const shown = () => {
      if (document.visibilityState === "visible") {
        check();
      }
    };
    const revived = (event: PageTransitionEvent) => {
      if (event.persisted) {
        check();
      }
    };
    check();
    document.addEventListener("visibilitychange", shown);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", revived);
    return () => {
      live.current = null;
      document.removeEventListener("visibilitychange", shown);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", revived);
    };
  }, [connection, check]);
  return check;
}
