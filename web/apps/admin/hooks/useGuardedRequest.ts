// 화면 위에 서는 쓰기 하나를 지키는 상태(answer-eval 티켓 16·20). 가는 동안 다른 동작을 받지 않고, 실패하면 그 화면에
// 알릴 것(제목과 원인)을 남긴다. 다음 쓰기가 그 알림을 지운다. 평가 첫 화면의 줄 메뉴와 결과 화면의 상태 단추가 쓴다.
import { useState } from "react";

export interface RequestNotice {
  readonly title: string;
  readonly cause: unknown;
}

export interface GuardedRequest {
  /** 쓰기가 가는 중이다. */
  readonly pending: boolean;
  /** 마지막 쓰기의 실패. 없으면 null 이다. */
  readonly notice: RequestNotice | null;
  /** 쓰기를 보낸다. 가는 중이면 아무것도 하지 않는다. `title` 은 실패했을 때 알림의 제목이다. */
  readonly run: (title: string, request: () => Promise<void>) => Promise<void>;
}

export function useGuardedRequest(): GuardedRequest {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<RequestNotice | null>(null);

  async function run(title: string, request: () => Promise<void>): Promise<void> {
    if (pending) {
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      await request();
    } catch (cause) {
      setNotice({ title, cause });
    } finally {
      setPending(false);
    }
  }

  return { pending, notice, run };
}
