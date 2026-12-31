// 로그인 단추가 로그인 주소를 새 창으로 여는 일(widget-login-state 명세 "새 창 로그인과 돌아온 신호"의 "여는 법", "연 창과의
// 연결을 끊지 않는다", "열지 못했을 때").
//
// - 누른 그 처리 안에서 곧바로 `window.open` 을 부른다. 창의 크기를 주지 않고, 그 앞에 토큰 묻기나 네트워크 요청을 두지
//   않는다. 브라우저는 사람이 누른 순간에 여는 창만 막지 않는다고 알기 때문이다. 연 뒤에 든 토큰을 버리고 한 번 묻는다.
// - 여는 순간에는 저장한 대화를 치웠다가 곧바로 되돌린다. 새 창은 저장소의 사본을 받아, 그 창의 위젯이 걸린 질문을 한 번 더
//   보낼 수 있기 때문이다(step-up-login 명세 "로그인 창에는 저장한 대화를 넘기지 않는다").
// - 연 창의 손잡이를 들고 1초마다 `closed` 를 본다. 닫힌 것을 보면 묻고 보기를 그친다. 위젯이 떼어지면 보기를 그친다.
// - 창을 돌려주지 않으면(브라우저가 막았다) 열지 못한 것이다. 화면이 링크를 보인다.
//
// 돌려주는 상태는 단추를 누른 뒤의 것이다(`opened`, `blocked`). 그 글을 언제 걷을지는 부르는 쪽이 지난 토큰 답으로 정한다.

import {
  isSignedInAnswer,
  sessionStore,
  WATCH_MS,
  withConversationsSetAside,
  type NewWindow,
  type TokenAnswer,
} from "@agent-os/widget-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Connection } from "../../lib/connection";

export interface LoginWindowControls {
  readonly state: NewWindow;
  /** 로그인 단추의 처리기다. 누른 그 처리 안에서 불러야 한다. */
  readonly open: () => void;
}

export function useLoginWindow(
  url: string | null,
  connection: Connection | null,
  /** 지난 토큰 답. 로그인한 사람이면 안내 글을 걷고 창 보기를 그친다. */
  last: TokenAnswer | null,
  /** 단추 뒤의 물음의 답. 주체를 견주는 대화가 받는다. */
  receive: (answer: TokenAnswer) => void,
  /** 연 창이 닫혔을 때 묻는다. 답은 대화가 스스로 받는다. */
  recheck: () => void,
  /** 단추를 누른 때 부른다. 거절 알림을 걷는다. */
  onPress: () => void,
): LoginWindowControls {
  const [state, setState] = useState<NewWindow>("idle");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // 렌더마다 바뀌는 처리기는 ref 로 들어, 보기가 다시 서지 않게 한다.
  const latest = useRef({ receive, recheck, onPress });
  useEffect(() => {
    latest.current = { receive, recheck, onPress };
  });

  const stop = useCallback(() => {
    if (timer.current !== null) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);
  useEffect(() => stop, [stop]);
  // 길이 바뀌면(값 파일을 다시 받았다) 앞 길의 보기는 이어 갈 곳이 없다.
  useEffect(() => stop, [connection, stop]);
  // 로그인한 사람의 토큰이 오면 안내 글은 할 일을 마쳤다. 다음에 다시 로그아웃되어도 낡은 글이 되살아나지 않게 비운다.
  const signedIn = isSignedInAnswer(last);
  useEffect(() => {
    if (signedIn) {
      stop();
      setState("idle");
    }
  }, [signedIn, stop]);

  const open = useCallback(() => {
    if (url === null || connection === null) {
      return;
    }
    const handle = withConversationsSetAside(sessionStore(), () => window.open(url, "_blank"));
    stop();
    latest.current.onPress();
    if (handle === null) {
      setState("blocked");
    } else {
      setState("opened");
      timer.current = setInterval(() => {
        if (handle.closed) {
          stop();
          latest.current.recheck();
        }
      }, WATCH_MS);
    }
    void connection.renew().then((answer) => {
      latest.current.receive(answer);
    });
  }, [url, connection, stop]);

  return { state, open };
}
