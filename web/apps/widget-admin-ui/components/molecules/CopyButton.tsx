// 주소 하나를 클립보드에 넣는 단추(portal-login-admin 티켓 07, 완성 화면 `mk-item-more.dc.html`). 누르면 단추의 글이 잠시 "복사했다"로 바뀌고,
// 브라우저가 복사를 막으면 "복사하지 못했다"로 바뀐다. 두 글은 화면 읽기 프로그램이 읽는 자리(`role="status"`)에도 선다. 단추의
// 접근 이름은 보이는 글과 어느 주소인지를 함께 말한다("복사: <라벨>").
import { Button } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";

/** 바뀐 글이 처음 글로 돌아가기까지의 시간(밀리초). */
const SHOWN_MS = 2000;

type CopyState = "idle" | "copied" | "failed";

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
  const [state, setState] = useState<CopyState>("idle");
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
    let next: CopyState;
    try {
      // 보안 맥락이 아니면 `navigator.clipboard` 가 없어 여기서 던진다. 그것도 복사하지 못한 것이다.
      await navigator.clipboard.writeText(text);
      next = "copied";
    } catch {
      next = "failed";
    }
    setState(next);
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      setState("idle");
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
