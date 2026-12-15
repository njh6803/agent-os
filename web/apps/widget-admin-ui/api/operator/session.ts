// 화면이 갱신을 부르는 규칙(portal-admin 티켓 04, 명세 "로그인 확인"의 "갱신을 일으키는 쪽은 화면이다"와 "답의 가름"). 위젯 관리
// 서버로 가는 운영자용 요청이 모두 지나는 한 층이라 화면마다 갱신을 다르게 쓰지 못한다.
//
// - 요청이 401 을 받으면 "갱신"(`POST /operator/refresh`)을 한 번 부른다. 갱신이 2xx 일 때만 같은 요청을 한 번 다시 보낸다. 다시
//   보낸 요청이 또 401 이면 갱신을 부르지 않고 로그인하지 않은 것으로 다룬다(같은 요청이 갱신을 끝없이 되풀이하지 않게 한다).
// - 같은 탭의 갱신은 하나다. 도는 갱신이 있으면 401 을 받은 다른 요청은 새 갱신을 보내지 않고 그것을 함께 기다리고, 그 응답이 온 뒤에
//   각자 한 번씩만 다시 나간다. 갱신이 끝나기 전에 둘째 갱신을 부르면 같은 갱신용 번호를 든 갱신이 둘 가서 로그인이 끊긴다(명세가
//   서버가 스스로 갱신하는 꼴에서 잰 것이고, 화면이 부르는 꼴은 명세도 어림으로 적는다. 이 층은 그 어림을 따라 갱신을 하나로 한다).
// - 갱신의 답도 같은 가름으로 읽는다. 401 이면 다시 보내지 않고 로그인하지 않은 것으로, 그 밖의 답이거나 닿지 못했으면 다시 보내지
//   않고 확인하지 못한 것으로 다룬다. 확인하지 못했을 때 로그인이 끝났다고 보이지 않는다.
//
// 401 을 받아 갱신까지 해 보고도 끝내 로그인하지 않았거나 확인하지 못한 것으로 끝나면 그 결말을 알린다(`onSessionVerdict`). 문
// (`OperatorScreen`)이 그것을 받아 화면을 바꾸므로, 문이 묻지 않은 다른 화면의 요청이 끝난 결말도 같은 곳에 닿는다. 401 이 없던
// 요청의 실패(503, 닿지 못함)는 로그인의 결말이 아니라 그 요청을 보낸 화면의 일이라 알리지 않고 `RequestFailure` 로 던진다.

import { createOperatorClient, type OperatorClient } from "@agent-os/widget-admin-client";
import { failureOf, unreachable } from "../failure";

let client: OperatorClient | null = null;

/** 운영자용 클라이언트. 만들 때 `location` 을 읽어 브라우저에서만 설 수 있다. 부를 때 만든다. */
export function operatorClient(): OperatorClient {
  if (client === null) {
    client = createOperatorClient(new URL("/", location.origin));
  }
  return client;
}

/** 요청이 끝내 이른 결말. 로그인하지 않았다, 로그인을 확인하지 못했다. */
export type SessionVerdict = "signed-out" | "unverified";

// 이 모듈의 상태(`listeners`, 아래 `renewing`)는 같은 탭에서 하나여야 해서 전역이다. 시험 사이에는 새지 않는다. `renewing` 은 갱신이
// 끝나면 스스로 비고, `listeners` 는 받는 쪽이 화면을 내릴 때 돌려받은 함수로 지운다(`testing/setup.ts` 가 시험마다 화면을 내린다).
const listeners = new Set<(verdict: SessionVerdict) => void>();

/** 결말을 받는다. 돌려주는 함수가 받기를 그만둔다. */
export function onSessionVerdict(listener: (verdict: SessionVerdict) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function announce(verdict: SessionVerdict): void {
  for (const listener of [...listeners]) {
    listener(verdict);
  }
}

/** 갱신의 답. 갱신이 받아 주었다, 로그인하지 않았다(401). 그 밖은 던진다. */
type Renewal = "renewed" | "signed-out";

async function renew(): Promise<Renewal> {
  const { error, response } = await operatorClient()
    .POST("/operator/refresh")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (response.ok) {
    return "renewed";
  }
  if (response.status === 401) {
    return "signed-out";
  }
  throw failureOf(response.status, error);
}

/** 도는 갱신. 있으면 새로 보내지 않고 이것을 함께 기다린다. */
let renewing: Promise<Renewal> | null = null;

function renewOnce(): Promise<Renewal> {
  renewing ??= renew().finally(() => {
    renewing = null;
  });
  return renewing;
}

/** 응답을 받지 못한 요청은 닿지 못한 실패로 던진다. */
function attempt<Sent extends { readonly response: Response }>(
  send: () => Promise<Sent>,
): Promise<Sent> {
  return send().catch((cause: unknown) => {
    throw unreachable(cause);
  });
}

/**
 * 운영자용 요청 하나를 보낸다. `send` 는 요청을 처음부터 짓는 함수다(다시 보낼 때 다시 부른다. 본문이 있는 요청도 본문을 처음부터
 * 짓는다). 06 부터 09 까지의 화면은 모든 운영자용 요청을 이것으로 보낸다.
 *
 * 돌려주는 것은 마지막 답이다. 로그인하지 않았으면 그 401 이고, 부른 쪽은 그 상태를 자기 화면의 일로 다루지 않아도 된다(문이 화면을
 * 바꾼다). 로그인을 확인하지 못했거나 응답을 받지 못했으면 `RequestFailure` 를 던진다.
 */
export async function sendOperator<Sent extends { readonly response: Response }>(
  send: () => Promise<Sent>,
): Promise<Sent> {
  const first = await attempt(send);
  if (first.response.status !== 401) {
    return first;
  }
  const renewal = await renewOnce().catch((failure: unknown) => {
    announce("unverified");
    throw failure;
  });
  if (renewal === "signed-out") {
    announce("signed-out");
    return first;
  }
  const again = await attempt(send);
  if (again.response.status === 401) {
    announce("signed-out");
  }
  return again;
}
