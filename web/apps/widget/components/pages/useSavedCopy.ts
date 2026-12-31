// 이 위젯이 마지막으로 읽거나 저장한 저장을 기억해, 같은 탭의 다른 페이지나 위젯이 저장을 바꿨는지 가른다. 넘겨받기와 걸린
// 질문 다시 보내기는 저장을 덮기 전에 이것을 본다(step-up-login 명세 "같은 질문을 다시 보내기").

import { sessionStore, storageKey, textOf } from "@agent-os/widget-ui";
import { useCallback, useRef } from "react";

export interface SavedCopy {
  /** 저장한 글자를 마지막으로 본 것으로 적는다. 읽거나 쓴 뒤에 부른다. */
  readonly note: () => void;
  /** 저장이 마지막으로 본 것과 다른가. 저장소에 닿지 못하면 화면에 있는 대로 판정한다(거짓). */
  readonly changedElsewhere: () => boolean;
}

export function useSavedCopy(agent: string | null): SavedCopy {
  // 저장소에 닿지 못하면 undefined 다.
  const seen = useRef<string | null | undefined>(undefined);
  const note = useCallback(() => {
    if (agent !== null) {
      seen.current = textOf(sessionStore(), storageKey(agent));
    }
  }, [agent]);
  const changedElsewhere = useCallback(() => {
    if (agent === null || seen.current === undefined) {
      return false;
    }
    const now = textOf(sessionStore(), storageKey(agent));
    return now !== undefined && now !== seen.current;
  }, [agent]);
  return { note, changedElsewhere };
}
