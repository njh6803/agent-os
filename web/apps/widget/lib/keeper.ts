// 받은 토큰을 메모리에 들고 끝나기 전까지 다시 쓰는 보관소(widget-login-state 명세 "토큰을 다시 쓰는 규칙"과 "묻는 때가 겹칠 때와
// 401"). 사이트에 토큰을 묻는 통로(iframe 방식의 메시지, 페이지 안 방식의 `tokenProvider`)는 그대로이고, 그 앞에서 언제
// 묻고 언제 든 것을 쓸지만 정한다. 브라우저 저장소에는 쓰지 않는다.
//
// - `use` 는 요청이 쓸 토큰이다. 든 토큰이 끝나지 않았으면 그것을 쓰고, 아니면 묻는다. 묻는 중인 물음이 있으면 새로 묻지 않고 그
//   답을 함께 쓴다.
// - `check` 는 뜰 때와 돌아온 신호의 물음이다. 든 토큰과 상관없이 묻되, 묻는 중인 물음이 있으면 그 답을 함께 쓴다.
// - `renew` 는 든 토큰을 버리고 한 번 묻는다(401 뒤, 로그인·로그아웃 단추 뒤). `ask` 는 까닭을 실어 묻는다. 둘은 앞선 물음의
//   답이 단추를 누르기 전의 상태일 수 있어 앞선 물음이 끝난 뒤 따로 묻는다.
//
// 물음은 한 줄로 선다. 앞선 물음이 끝나야 다음 물음을 통로에 부르므로 늦게 온 앞선 답이 뒤 답을 덮을 수 없다. `renew` 로
// 든 토큰을 버린 뒤에는 그 전에 시작한 물음의 답을 들지 않는다(그 답은 부른 쪽에 가지만 보관소는 들지 않는다).
//
// 관찰자(`Observer`)는 통로가 답할 때마다 그 답을 물은 차례대로 받는다. 요청이 쓴 물음의 답도 받는다. 뜰 때의 물음을 요청이
// 함께 쓰면 `check` 의 답이 `claimed` 로 표시되어 화면이 그 답을 따로 다루지 않으므로, 요청이 사이트에게서 받은 상태
// 답(`notice-required` 등)을 화면이 알아채는 길은 관찰자뿐이다.
//
// 주체(`iss`, `sub`)나 끝(`iat`, `exp`)을 읽지 못하는 토큰은 들지 않는다. 앞의 것은 받지 못한 토큰과 같게 다뤄지고(drivers 의
// `authorize`), 뒤의 것은 그 물음의 요청 한 번에만 쓰인다.

import type { TokenAnswer, TokenReason } from "./answer";
import { usableUntil } from "./expiry";
import { bundleOf } from "./storage";

/** 사이트에 토큰을 묻는 통로. 받지 못한 것도 `{ kind: "none" }` 으로 풀리고 거부하지 않는다. */
export type Channel = (reason?: TokenReason) => Promise<TokenAnswer>;

/** 요청이 쓸 토큰의 답. `fresh` 는 이 요청을 위해(또는 이 요청이 기다린 물음으로) 방금 받은 것이다. */
export interface Used {
  readonly answer: TokenAnswer;
  readonly fresh: boolean;
}

/** 뜰 때와 돌아온 신호의 물음이 받은 답. `claimed` 는 요청이 그 답을 함께 써서 요청 쪽이 이미 견주었다는 뜻이다. */
export interface Checked {
  readonly answer: TokenAnswer;
  readonly claimed: boolean;
}

export interface Keeper {
  readonly use: () => Promise<Used>;
  readonly check: () => Promise<Checked>;
  /** 든 토큰을 버리고 앞선 물음이 끝난 뒤 한 번 묻는다. */
  readonly renew: () => Promise<TokenAnswer>;
  /** 까닭을 실어 앞선 물음이 끝난 뒤 한 번 묻는다. */
  readonly ask: (reason: TokenReason) => Promise<TokenAnswer>;
}

type Held = Extract<TokenAnswer, { readonly kind: "token" }>;

const NONE: TokenAnswer = { kind: "none" };

/** 통로를 부르고 던지거나 거부해도 받지 못한 것으로 푼다. */
async function safely(channel: Channel, reason: TokenReason | undefined): Promise<TokenAnswer> {
  try {
    return await channel(reason);
  } catch {
    return NONE;
  }
}

/** 답을 기다리는 물음 하나. */
class Pending {
  /** 요청이 이 물음의 답을 함께 쓰기로 했거나 부른 쪽이 직접 받는다. */
  claimed = false;
  readonly settled: Promise<TokenAnswer>;

  constructor(run: () => Promise<TokenAnswer>) {
    this.settled = run();
  }
}

/**
 * 통로가 답할 때마다 부른다. 누가 물었든(요청, 뜰 때와 돌아온 신호, 단추 뒤의 물음) 사이트의 답을 물은 차례대로 본다(든
 * 토큰을 다시 쓴 요청은 통로를 부르지 않으므로 오지 않는다). 지난 토큰 답으로 화면을 고르는 쪽(lib/login.ts)과 고지 확인
 * 덮개가 `notice-required` 를 알아채는 쪽이 쓴다. 요청이 함께 쓴 답은 뜰 때의 물음이 넘기지 않아(`claimed`) 그 길로는
 * 놓치기 때문이다. `renew` 로 버린 뒤 늦게 온 답도 알린다. 그 답도 사이트가 실제로 한 답이다.
 */
export type Observer = (answer: TokenAnswer) => void;

export function createKeeper(channel: Channel, observe?: Observer): Keeper {
  let held: { readonly answer: Held; readonly until: number } | null = null;
  // 마지막으로 만든, 아직 답이 없는 물음. 새 요청은 이것에 함께 선다.
  let latest: Pending | null = null;
  // 앞선 물음이 끝나야 다음 물음을 부른다.
  let tail: Promise<unknown> = Promise.resolve();
  // `renew` 가 든 토큰을 버릴 때마다 오른다. 그 전에 시작한 물음의 답은 들지 않는다.
  let generation = 0;

  function keep(answer: TokenAnswer): void {
    if (answer.kind !== "token") {
      held = null;
      return;
    }
    // 주체(iss, sub)나 끝(iat, exp)을 읽지 못하는 토큰은 들지 않는다. 앞의 것은 받지 못한 것과 같고 뒤의 것은 한 번만 쓰인다.
    const until = bundleOf(answer.token) === null ? null : usableUntil(answer.token, Date.now());
    held = until === null ? null : { answer, until };
  }

  function start(reason: TokenReason | undefined): Pending {
    const mine = generation;
    const behind = tail;
    const pending: Pending = new Pending(async () => {
      await behind;
      const answer = await safely(channel, reason);
      if (mine === generation) {
        keep(answer);
      }
      observe?.(answer);
      if (latest === pending) {
        latest = null;
      }
      return answer;
    });
    latest = pending;
    tail = pending.settled;
    return pending;
  }

  return {
    use: () => {
      const current = held;
      if (current !== null && Date.now() < current.until) {
        return Promise.resolve({ answer: current.answer, fresh: false });
      }
      held = null;
      const pending = latest ?? start(undefined);
      pending.claimed = true;
      return pending.settled.then((answer) => ({ answer, fresh: true }));
    },
    check: () => {
      const pending = latest ?? start(undefined);
      return pending.settled.then((answer) => ({ answer, claimed: pending.claimed }));
    },
    renew: () => {
      held = null;
      generation += 1;
      const pending = start(undefined);
      pending.claimed = true;
      return pending.settled;
    },
    ask: (reason) => {
      const pending = start(reason);
      pending.claimed = true;
      return pending.settled;
    },
  };
}
