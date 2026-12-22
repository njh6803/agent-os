// 운영자 로그인 상태의 훅(portal-admin 티켓 03·04). 쿠키는 HttpOnly 라 화면은 로그인했는지를 "지금 누구인지"를 읽어서만 안다.
// 읽은 것은 SWR 이 들고, 이 훅은 그 값에 이 탭의 사정(로그인이 확인된 적이 있는지, 보안 맥락인지)을 더해 화면이 그릴 상태 하나로
// 내놓는다.

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import useSWR from "swr";
import { onSessionVerdict, readWhoAmI, type WhoAmI } from "../../../api/operator";

export const operatorKeys = {
  whoAmI: () => ["operator", "me"] as const,
};

/**
 * 화면이 그릴 로그인 상태. 읽는 중이면 `checking`(틀만 그린다), 로그인했으면 `signed-in`, 로그인하지 않았으면 `signed-out`
 * (이 탭에서 로그인이 한 번이라도 확인된 뒤면 `expired`), 서버가 로그인을 확인하지 못했으면 `unverified`, 브라우저가 이 페이지를
 * 보안 맥락으로 보지 않으면 `insecure`(요청을 보내지 않는다).
 */
export type OperatorLogin =
  | { readonly kind: "checking" }
  | { readonly kind: "signed-in"; readonly name: string }
  | { readonly kind: "signed-out"; readonly expired: boolean }
  | { readonly kind: "unverified" }
  | { readonly kind: "insecure" };

export interface OperatorLoginState {
  readonly login: OperatorLogin;
  /** 다시 묻는다. */
  readonly recheck: () => void;
  /** 다시 묻는 중이다. 이미 보인 것을 지우지 않는다. */
  readonly rechecking: boolean;
}

function subscribeNothing(): () => void {
  // 보안 맥락인지는 이 문서가 사는 동안 바뀌지 않는다.
  return () => undefined;
}

/** 이 페이지의 보안 맥락. 서버가 그리거나 그 그림을 이어받는 첫 그림에서는 브라우저에 물을 수 없어 `unknown`이다. */
type Secure = "unknown" | "secure" | "insecure";

function readSecure(): Secure {
  // 브라우저가 보안 맥락이 아니라고 말할 때만 안전하지 않다. 이 값을 갖추지 않은 환경(시험의 jsdom 등)에서는 값이 없고, 모르면 묻는다.
  const reported: unknown = Reflect.get(window, "isSecureContext");
  return reported === false ? "insecure" : "secure";
}

function secureBeforeAsking(): Secure {
  // 서버가 미리 그린 화면을 이어받는 첫 그림은 이 값으로 그린다. 여기서 "안전하다"고 하면 요청이 그 첫 그림에서 이미 나가, 안전하지
  // 않은 주소에서도 한 번 나간다. 이어받은 뒤 브라우저의 값으로 다시 그릴 때 요청을 연다.
  return "unknown";
}

/**
 * 지금 누구인지를 읽어 로그인 상태를 낸다. 화면이 뜰 때 한 번 읽고, 그 탭이 다시 보이게 될 때 다시 읽는다. 창 포커스나 시간 흐름이나
 * 실패로는 다시 읽지 않는다. 다시 읽는 때는 이 둘과 `recheck`(다시 확인 단추)뿐이다.
 *
 * 문이 묻지 않은 다른 요청이 끝내 로그인하지 않았거나 확인하지 못한 것으로 끝나면(`onSessionVerdict`) 그 결말을 같은 값에 넣는다.
 */
export function useOperatorLogin(): OperatorLoginState {
  const secure = useSyncExternalStore(subscribeNothing, readSecure, secureBeforeAsking);
  const { data, mutate, isValidating } = useSWR<WhoAmI>(
    secure === "secure" ? operatorKeys.whoAmI() : null,
    readWhoAmI,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      refreshInterval: 0,
      shouldRetryOnError: false,
    },
  );
  const [seenSignedIn, setSeenSignedIn] = useState(false);
  if (data?.kind === "signed-in" && !seenSignedIn) {
    setSeenSignedIn(true);
  }

  useEffect(
    () =>
      onSessionVerdict((kind) => {
        void mutate({ kind }, { revalidate: false });
      }),
    [mutate],
  );
  useEffect(() => {
    function askWhenShown(): void {
      if (document.visibilityState === "visible") {
        void mutate();
      }
    }
    document.addEventListener("visibilitychange", askWhenShown);
    return () => {
      document.removeEventListener("visibilitychange", askWhenShown);
    };
  }, [mutate]);
  const recheck = useCallback(() => {
    void mutate();
  }, [mutate]);

  return {
    login: loginOf({ secure, answer: data, seenSignedIn }),
    recheck,
    rechecking: isValidating,
  };
}

interface LoginInputs {
  readonly secure: Secure;
  /** 지금 누구인지의 답. 아직 읽지 못했으면 없다. */
  readonly answer: WhoAmI | undefined;
  /** 이 탭에서 로그인이 한 번이라도 확인된 적이 있다. */
  readonly seenSignedIn: boolean;
}

function loginOf({ secure, answer: data, seenSignedIn }: LoginInputs): OperatorLogin {
  if (secure === "insecure") {
    return { kind: "insecure" };
  }
  if (data === undefined) {
    return { kind: "checking" };
  }
  switch (data.kind) {
    case "signed-in":
      return data;
    case "signed-out":
      return { kind: "signed-out", expired: seenSignedIn };
    case "unverified":
      return { kind: "unverified" };
  }
}
