// 주소 하나를 클립보드에 넣는 단추(portal-login-admin 티켓 07, 완성 화면 `mk-item-more.dc.html`). 누르면 단추의 글이 잠시 "복사했다"로 바뀌고,
// 브라우저가 복사를 막으면 "복사하지 못했다"로 바뀐다. 두 글은 화면 읽기 프로그램이 읽는 자리(`role="status"`)에도 선다. 단추의
// 접근 이름은 보이는 글과 어느 주소인지를 함께 말한다("복사: <라벨>").
import { Button } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";

/** 바뀐 글이 처음 글로 돌아가기까지의 시간(밀리초). */
const SHOWN_MS = 2000;

type CopyState = "idle" | "copied" | "failed";

/** 마지막으로 누른 결과와 그때 복사하려던 글. */
interface CopyResult {
  readonly state: "copied" | "failed";
  readonly text: string;
}

const BUTTON_TEXT: Readonly<Record<CopyState, string>> = {
  idle: "복사",
  copied: "복사했다",
  failed: "복사하지 못했다",
};

interface CopyButtonProps {
  /** 클립보드에 넣을 글. */
  readonly text: string;
  /** 무엇을 복사하는지. 접근 이름에 붙는다. */
  readonly label: string;
}

export function CopyButton({ text, label }: CopyButtonProps) {
  const [result, setResult] = useState<CopyResult | null>(null);
  // 복사한 뒤 글이 바뀌면(이름을 고쳐 주소가 달라지면) 결과를 보이지 않는다. 클립보드에 든 것은 옛 글이다.
  const state: CopyState = result?.text === text ? result.state : "idle";
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  async function copy(): Promise<void> {
    let next: CopyResult["state"];
    try {
      // 보안 맥락이 아니면 `navigator.clipboard` 가 없어 여기서 던진다. 그것도 복사하지 못한 것이다.
      await navigator.clipboard.writeText(text);
      next = "copied";
    } catch {
      next = "failed";
    }
    setResult({ state: next, text });
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      setResult(null);
    }, SHOWN_MS);
  }

  return (
    <div className="shrink-0">
      <Button
        variant="secondary"
        icon="copy"
        aria-label={`${BUTTON_TEXT[state]}: ${label}`}
        onClick={() => {
          void copy();
        }}
      >
        {BUTTON_TEXT[state]}
      </Button>
      <span role="status" className="sr-only">
        {state === "idle" ? "" : BUTTON_TEXT[state]}
      </span>
    </div>
  );
}
