// 두 화면이 답을 그리는 진짜 부품(`Markdown`)으로 대화를 그리고, 글을 풀어 보이는 규칙의 후보를 브라우저에서 돌린다.
// `reveal.mjs` 가 묶어서 연다. 여기 있는 것은 재기 위한 것이고 제품의 코드가 아니다.
import { memo, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Markdown } from "../../../../web/packages/ui/src/components/molecules/Markdown.tsx";

const PARAGRAPH = [
  "**육아휴직**은 만 8세 이하의 자녀를 둔 근로자가 **자녀 1명당 최대 1년**까지 쓸 수 있습니다. [1]",
  "",
  "- **신청서**: 휴직 시작 30일 전까지 인사팀에 냅니다. [2]",
  "- **가족관계증명서**: 자녀의 생년월일이 나오는 것으로 냅니다.",
  "",
  "| 기간 | 급여 |",
  "| --- | --- |",
  "| 1~3개월 | 통상임금의 100% |",
  "",
  "",
].join("\n");

/** 기본 에이전트의 답 모양(굵은 글씨, 번호, 목록, 표)을 되풀이한 글. */
function answer(length: number): string {
  return PARAGRAPH.repeat(Math.ceil(length / PARAGRAPH.length)).slice(0, length);
}

const Kept = memo(Markdown);

interface Shape {
  /** 지나간 답의 수와 하나의 길이. */
  readonly past: number;
  readonly pastLength: number;
  /** 지나간 답을 글이 바뀔 때만 다시 그리는가. */
  readonly kept: boolean;
}

function Talk({ shape, writing }: { shape: Shape; writing: string }): ReactNode {
  const Past = shape.kept ? Kept : Markdown;
  const old = answer(shape.pastLength);
  return (
    <div>
      {Array.from({ length: shape.past }, (_, index) => (
        <Past key={index} text={old} />
      ))}
      <Markdown text={writing} />
    </div>
  );
}

const holder = document.createElement("div");
document.body.append(holder);
const root = createRoot(holder);

function draw(shape: Shape, writing: string): number {
  const started = performance.now();
  flushSync(() => root.render(<Talk shape={shape} writing={writing} />));
  // 배치까지 끝나게 한다.
  void document.body.offsetHeight;
  return performance.now() - started;
}

/** 글을 조금씩 늘려 가며 한 번 그리는 데 걸린 시간들(밀리초). 처음 다섯은 데우기라 버린다. */
function drawing(shape: Shape, length: number, times: number): number[] {
  const full = answer(length);
  const took: number[] = [];
  for (let turn = 0; turn < times + 5; turn += 1) {
    took.push(draw(shape, full.slice(0, length - times - 5 + turn)));
  }
  return took.slice(5);
}

interface Rule {
  /** 밀린 글을 이 시간(초)에 따라잡는 빠르기로 보인다. */
  readonly catchUp: number;
  /** 아무리 조금 밀려도 초당 이만큼은 보인다. */
  readonly least: number;
  /** 그린 뒤 다음 그리기까지 적어도 이만큼(밀리초) 쉰다. */
  readonly rest: number;
}

interface Revealed {
  /** 마지막 글자가 온 때부터 모두 보일 때까지(밀리초). */
  readonly tail: number;
  /** 첫 글자가 온 때부터 첫 글자가 보일 때까지. */
  readonly first: number;
  readonly draws: number;
  /** 가장 길게 화면이 멈춘 시간(이어진 두 그림 사이). */
  readonly stall: number;
  /** 글이 오는 동안 가장 많이 밀린 글자 수(처음 1초는 뺀다). */
  readonly behind: number;
  readonly shown: number;
}

/** 글이 `arrivals`(밀리초, 글자 수)대로 올 때 규칙대로 풀어 보인다. */
function revealing(shape: Shape, arrivals: [number, number][], rule: Rule): Promise<Revealed> {
  const total = arrivals.reduce((sum, [, size]) => sum + size, 0);
  const full = answer(total);
  const last = arrivals.at(-1)?.[0] ?? 0;
  draw(shape, "");
  return new Promise((done) => {
    const began = performance.now();
    let before = began;
    let drawn = 0;
    let drawnAt = Number.NEGATIVE_INFINITY;
    let shown = 0;
    let first = 0;
    let draws = 0;
    let stall = 0;
    let behind = 0;
    const step = (): void => {
      const now = performance.now();
      const at = now - began;
      const received = arrivals.reduce((sum, [when, size]) => sum + (when <= at ? size : 0), 0);
      // 받았지만 아직 화면에 없는 글자 수. 이번 프레임에 그리기 전에 센다.
      if (at > 1000 && at < last) behind = Math.max(behind, received - drawn);
      const seconds = (now - before) / 1000;
      before = now;
      const speed = Math.max(rule.least, (received - shown) / rule.catchUp);
      shown = Math.min(received, shown + speed * seconds);
      const upTo = Math.floor(shown);
      if (upTo > drawn && now - drawnAt >= rule.rest) {
        drawn = upTo;
        draws += 1;
        draw(shape, full.slice(0, drawn));
        // 첫 글자와 멈춘 시간과 쉼은 그리기가 끝난 때부터 센다.
        const painted = performance.now();
        if (draws === 1) first = painted - began - (arrivals[0]?.[0] ?? 0);
        else stall = Math.max(stall, painted - drawnAt);
        drawnAt = painted;
      }
      if (drawn < total) {
        requestAnimationFrame(step);
        return;
      }
      done({
        tail: performance.now() - began - last,
        first,
        draws,
        stall,
        behind,
        shown: drawn,
      });
    };
    requestAnimationFrame(step);
  });
}

declare global {
  interface Window {
    probe: { drawing: typeof drawing; revealing: typeof revealing };
  }
}
window.probe = { drawing, revealing };
