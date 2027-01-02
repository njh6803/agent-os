// 글을 차례로 풀어 보이는 부품(answer-streaming 명세 "글을 풀어 보이는 빠르기", ADR 0075). 위젯의 '대화'가 쓰고 있는 글과
// 답을 이것으로 그리고, 관리 화면의 '대화'도 이것으로 그릴 자리다(answer-streaming 06, 08). 빠르기의 셈은 `../../reveal/reveal.ts`, 덜 온 끝을 감추는 일은 `Markdown` 의
// `stage="arriving"` 이 맡는다. 자를 자리는 받은 글 전체가 아니라 지금 보이려는 앞부분을 보고 정해야 하므로, 앞부분을 잘라
// `Markdown` 에 넘긴다.
//
// 아직 다 풀어 보이지 않았으면 글이 다 왔어도 덜 온 글의 방식으로 그린다. 다 풀어 보인 뒤에는 `stage` 를 따른다. 바로 보이는 때는
// `reveal="immediate"` 를 주었을 때와, 기기가 움직임을 줄이도록 설정됐을 때와, 새 글이 지금 보인 글로 시작하지 않을 때다. 뒤의 것은
// 에이전트 코드가 글을 고쳤거나 다른 글로 바뀐 것이라 처음부터 다시 풀지 않는다. 시간은 지난 시간으로 세어, 다른 탭을 보다
// 돌아오면 그사이 온 글이 바로 보인다.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { graphemeCut, REST_MS, revealedAfter } from "../../reveal/reveal";
import { Markdown, type MarkdownStage } from "./Markdown";

export interface RevealingMarkdownProps {
  /** 지금까지 받은 글 전체. */
  text: string;
  /** 다 풀어 보인 뒤의 방식. 쓰고 있거나 사람이 멈춘 글은 `arriving`, 실행이 스스로 끝난 답은 `complete`(기본). */
  stage?: MarkdownStage;
  /** 기본은 차례로 풀어 보인다(`gradual`). `immediate` 는 다시 연결해 받은 쓴 데까지의 글과 멈춘 답에 쓴다. */
  reveal?: "gradual" | "immediate";
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** 움직임 줄이기를 묻는 값. `matchMedia` 가 없는 곳(jsdom)에서는 null 이다. */
function reducedMotionQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION) : null;
}

function subscribeReducedMotion(changed: () => void): () => void {
  const query = reducedMotionQuery();
  query?.addEventListener("change", changed);
  return () => {
    query?.removeEventListener("change", changed);
  };
}

/** 기기가 움직임을 줄이도록 설정됐는가. 서버 렌더와 `matchMedia` 가 없는 곳에서는 아니다. */
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => reducedMotionQuery()?.matches ?? false,
    () => false,
  );
}

interface Progress {
  /** `shown` 이 세는 글. */
  readonly text: string;
  /** 보인 글자 수(UTF-16 코드 단위). 소수다. */
  readonly shown: number;
}

export function RevealingMarkdown({
  text,
  stage = "complete",
  reveal = "gradual",
}: RevealingMarkdownProps) {
  const instant = useReducedMotion() || reveal === "immediate";
  const [progress, setProgress] = useState<Progress>(() => ({
    text,
    shown: instant ? text.length : 0,
  }));
  // 글이 바뀌었거나 바로 보이는 때면 그리는 중에 진척을 맞춘다. 한 번 그린 뒤에 맞추면 그사이의 그림에 옛 길이가 보인다.
  let shown = progress.shown;
  if (instant) shown = text.length;
  else if (text !== progress.text) {
    const before = progress.text.slice(0, graphemeCut(progress.text, Math.floor(progress.shown)));
    if (!text.startsWith(before)) shown = text.length;
  }
  if (text !== progress.text || shown !== progress.shown) setProgress({ text, shown });

  const behind = shown < text.length;
  // 그린 뒤 쉬었다가 지난 시간만큼 늘린다. 조각이 자주 와도 타이머를 다시 걸지 않도록 `tick` 만 본다.
  const [tick, setTick] = useState(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!behind) {
      last.current = null;
      return undefined;
    }
    last.current ??= performance.now();
    const timer = setTimeout(() => {
      const now = performance.now();
      const elapsed = now - (last.current ?? now);
      last.current = now;
      setProgress((previous) => ({
        text: previous.text,
        shown: revealedAfter(previous.shown, previous.text.length, elapsed),
      }));
      setTick((count) => count + 1);
    }, REST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [behind, tick]);

  const cut = graphemeCut(text, Math.floor(shown));
  return <Markdown text={text.slice(0, cut)} stage={cut < text.length ? "arriving" : stage} />;
}
