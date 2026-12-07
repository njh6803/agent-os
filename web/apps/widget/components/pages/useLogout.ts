// 이름 줄의 "로그아웃" 단추가 하는 일(widget-login-state 명세 "로그아웃"과 "새 창으로 열기"). 위젯은 사이트의 응답이 아니라
// 그 뒤에 새로 받은 토큰 답으로 로그아웃됐는지를 판정한다(lib/logout.ts 의 `judgeLogout`).
//
// - 창 없이 부르기(기본): 쿠키를 실은 POST 를 보내고 든 토큰을 버리고 한 번 묻는다. 그 답을 곧바로 판정한다.
// - 새 창으로 열기: 누른 처리 안에서 곧바로 `window.open` 을 부르고(앞에 토큰 묻기나 요청을 두지 않는다), 든 토큰을 버리고 한 번
//   묻고, 1초마다 연 창의 `closed` 를 본다. 연 직후의 같은 사람의 답은 사람이 아직 새 창에서 마치지 못한 것이라 알림을 띄우지
//   않고, 돌아온 신호(연 창이 닫힘 포함)가 받은 답으로만 판정한다(`listen: "signals"`).
// - 판정(`settle`): 로그인한 사람의 것이 아닌 답이면 로그아웃된 것이라 대화와 입력창을 비우고 그 답대로 그린다. 로그인한 사람의
//   것이면 누른 순간 든 주체와 견주어, 다르면 알림 없이 새 사람대로 그리고 같으면 "로그아웃하지 못했습니다." 알림을 띄운다.
//   답을 받지 못했으면 판정하지 않고 알림만 띄운다.
// - 알림이 선 뒤에도 다음 답을 기다린다(`armed`). 그 답이 로그인한 사람의 것이 아니거나 다른 사람의 것이면 알림이 걷힌다.
//   누르기 전에 줄 서 있던 낡은 답이 거짓 알림을 만들지 않게, 누른 직후의 답은 약속의 `.then` 이 직접 판정하고 그 뒤의 답부터
//   `watch` 가 본다.

import { useCallback, useEffect, useRef, useState } from "react";
import type { TokenAnswer } from "../../lib/answer";
import type { Connection } from "../../lib/connection";
import { judgeLogout, requestLogout, type LogoutAlert } from "../../lib/logout";
import { WATCH_MS, type NewWindow } from "../../lib/newWindow";
import type { Bundle } from "../../lib/storage";
import type { LogoutMethod } from "../../lib/widgetSettings";

/** 대화가 로그아웃된 것을 받아들이는 길. useConversation 이 낸다. */
export interface LogoutHandlers {
  /** 요청이 쓰지 않은 토큰 답을 대화에 알린다. 주체가 바뀌었으면 대화와 입력창을 비운다. */
  readonly receive: (answer: TokenAnswer) => void;
  /** 로그아웃된 것으로 보고 대화와 입력창과 저장과 든 주체를 비운다. */
  readonly loggedOut: () => void;
  /** 지금 든 주체. */
  readonly held: () => Bundle | null;
  /** 연 창이 닫혔을 때 묻는다. 답은 `watch` 로 온다. */
  readonly recheck: () => void;
}

export interface LogoutControls {
  /** 창 없이 부른 요청을 기다리는 중. 단추가 불러오는 중이 된다. */
  readonly busy: boolean;
  /** 새 창으로 열기를 누른 뒤의 자리. */
  readonly window: NewWindow;
  /** 대화 끝에 세울 알림. null 이면 없다. */
  readonly note: LogoutAlert | null;
  /** 로그아웃 단추의 처리기. 누른 그 처리 안에서 불러야 한다. */
  readonly press: () => void;
  /** 보관소가 알린 답. 다음 답을 기다리는 동안에만 판정한다. */
  readonly watch: (answer: TokenAnswer) => void;
  /** 돌아온 신호가 받은 답. 다음 답을 기다리는 동안에만 판정한다. */
  readonly signal: (answer: TokenAnswer) => void;
}

/**
 * 판정할 답이 어느 물음의 것인가. `just-opened` 는 새 창을 연 직후의 물음이라 사람이 아직 마치지 못했을 수 있고, `settled` 는
 * 창 없이 부른 요청이 끝난 뒤나 돌아온 신호의 물음이라 마칠 때가 지났다.
 */
type Asked = "just-opened" | "settled";

/** 다음 답을 기다리는 판정. `signals` 는 돌아온 신호가 받은 같은 사람의 답만, `all` 은 보관소가 알리는 모든 답을 판정한다. */
type Listen = "signals" | "all";

/** `held` 는 단추를 누른 순간 든 주체다. */
interface Armed {
  readonly held: Bundle | null;
  readonly listen: Listen;
}

/**
 * 판정 뒤의 자리. `window` 가 `keep` 이면 연 창을 지켜보는 것(보기와 창의 자리)을 그대로 두고, `close` 이면 보기를 멈추고 창의
 * 자리도 비운다.
 */
interface Rest {
  readonly armed: Armed | null;
  readonly note: LogoutAlert | null;
  readonly window: "keep" | "close";
}

/** 기다리지도 알리지도 않고 창도 걷은 자리. */
const CLEARED: Rest = { armed: null, note: null, window: "close" };

export function useLogout(
  url: string | null,
  method: LogoutMethod,
  connection: Connection | null,
  handlers: LogoutHandlers,
): LogoutControls {
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<NewWindow>("idle");
  const [note, setNote] = useState<LogoutAlert | null>(null);
  const armed = useRef<Armed | null>(null);
  const pressing = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // 길이 바뀌거나 위젯이 걷히면 오른다. 그 전에 누른 일의 늦은 답은 버린다.
  const epoch = useRef(0);
  // 렌더마다 바뀌는 처리기는 ref 로 들어, 보기와 판정이 다시 서지 않게 한다.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  const stop = useCallback(() => {
    if (timer.current !== null) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  /** 기다림, 알림, 창의 자리를 한 번에 바꾼다. 갈래마다 같은 전이를 되풀이하지 않게 한 곳에 둔다. */
  const rest = useCallback(
    (next: Rest) => {
      armed.current = next.armed;
      if (next.window === "close") {
        stop();
        setOpened("idle");
      }
      setNote(next.note);
    },
    [stop],
  );

  useEffect(() => {
    rest(CLEARED);
    return () => {
      epoch.current += 1;
      armed.current = null;
      stop();
    };
  }, [connection, rest, stop]);

  const settle = useCallback(
    (answer: TokenAnswer, held: Bundle | null, asked: Asked) => {
      const verdict = judgeLogout(answer, held);
      if (verdict === "unreceived") {
        // 새 창을 연 직후이거나 이미 신호만 기다리던 중이면 신호만 기다리는 것을 이어, 새 창을 열어 둔 채 보낸 질문의 같은
        // 사람의 답이 거짓 알림을 만들지 않게 한다.
        const listen =
          asked === "just-opened" || armed.current?.listen === "signals" ? "signals" : "all";
        rest({ armed: { held, listen }, note: "unreceived", window: "keep" });
        return;
      }
      if (verdict === "still-signed-in") {
        latest.current.receive(answer);
        if (asked === "just-opened") {
          // 사람이 새 창에서 마치기를 기다린다. 돌아온 신호의 답이 판정한다.
          rest({ armed: { held, listen: "signals" }, note: null, window: "keep" });
        } else {
          // 알림이 선 뒤에도 기다려, 그 뒤 로그아웃되거나 다른 사람이 로그인하면 알림을 걷는다.
          rest({ armed: { held, listen: "all" }, note: "failed", window: "close" });
        }
        return;
      }
      rest(CLEARED);
      if (verdict === "signed-out") {
        latest.current.loggedOut();
      }
      latest.current.receive(answer);
    },
    [rest],
  );

  const watch = useCallback(
    (answer: TokenAnswer) => {
      const waiting = armed.current;
      if (waiting === null) {
        return;
      }
      if (waiting.listen === "signals" && judgeLogout(answer, waiting.held) === "still-signed-in") {
        return;
      }
      settle(answer, waiting.held, "settled");
    },
    [settle],
  );

  const signal = useCallback(
    (answer: TokenAnswer) => {
      const waiting = armed.current;
      if (waiting !== null) {
        settle(answer, waiting.held, "settled");
      }
    },
    [settle],
  );

  /** 새 창으로 열기. 누른 처리 안에서 곧바로 창을 연다. 앞에 다른 일을 두지 않는다. */
  const openWindow = useCallback(
    (target: string, held: Bundle | null, ask: Connection, mine: number) => {
      const handle = window.open(target, "_blank");
      if (handle === null) {
        setOpened("blocked");
      } else {
        setOpened("opened");
        timer.current = setInterval(() => {
          if (handle.closed) {
            stop();
            latest.current.recheck();
          }
        }, WATCH_MS);
      }
      void ask.renew().then((answer) => {
        if (mine !== epoch.current) {
          return;
        }
        settle(answer, held, "just-opened");
        // 첫 물음이 오는 중에 연 창이 닫혔으면 그 닫힘 신호의 답은 이 물음에 합쳐져 신호 길로 오지 않았다. 신호만 기다리는 채로
        // 남지 않게 지금 한 번 더 묻는다.
        if (
          handle !== null &&
          handle.closed &&
          timer.current === null &&
          armed.current?.listen === "signals"
        ) {
          latest.current.recheck();
        }
      });
    },
    [stop, settle],
  );

  /** 창 없이 부르기. 요청이 끝난 뒤 든 토큰을 버리고 새로 물어 곧바로 판정한다. */
  const callQuietly = useCallback(
    (target: string, held: Bundle | null, ask: Connection, mine: number) => {
      pressing.current = true;
      setBusy(true);
      void requestLogout(target)
        .then(() => ask.renew())
        .then((answer) => {
          if (mine === epoch.current) {
            settle(answer, held, "settled");
          }
        })
        .finally(() => {
          pressing.current = false;
          setBusy(false);
        });
    },
    [settle],
  );

  const press = useCallback(() => {
    // 요청을 기다리는 중이거나 연 창이 아직 열려 있으면(창을 지켜보는 중) 다시 누른 것은 무시한다. 창이 둘 열리지 않게 한다.
    if (url === null || connection === null || pressing.current || timer.current !== null) {
      return;
    }
    rest(CLEARED);
    const held = latest.current.held();
    if (method === "new_window") {
      openWindow(url, held, connection, epoch.current);
    } else {
      callQuietly(url, held, connection, epoch.current);
    }
  }, [url, method, connection, rest, openWindow, callQuietly]);

  return { busy, window: opened, note, press, watch, signal };
}
