// 글의 맨 끝에 붙은 주소를 링크가 아니라 글자로 두는 변환(ADR 0075 결정 "덜 온 모양은 끝부분만 감춘다"의 후보).
//
// 대괄호 없이 쓴 주소(`https://…`, `www.…`)는 모양만 보고 덜 온 것을 알 수 없다. `https://www.example.co.kr` 을 쓰는 도중에는
// `https://www.example.co` 라는 다른 사이트의 주소가 된다. 그래서 쓰고 있는 글과 사람이 멈춘 글에서는, 주소와 글의 끝 사이에
// 공백이나 줄바꿈이 없으면 파서가 지은 링크를 벗겨 글자만 남긴다. 다 온 답에는 이 변환을 끼우지 않는다.
//
// 닫는 괄호가 뒤에 와도 끝난 것으로 보지 않는다. answer-markdown 05 뒤로는 부품이 짝 없는 닫는 괄호에서 주소를 끊어 주소가
// 바뀌지는 않지만, `)` 에서 누를 수 있게 된 주소가 바로 뒤에 글자가 오면(`(https://…)에서`) 도로 글자가 된다. `ends` 는 그
// 차이를 재려고 둔 인자다.
//
// `[글](주소)` 와 `<주소>` 는 닫는 기호가 있어 여기서 다루지 않는다. 덜 온 것은 `settled` 가 감춘다. 원문의 위치를 보므로 글자
// 노드를 합치는 변환(`plugin.ts`)보다 먼저 돈다.
import type { Link, Nodes, Root } from "mdast";
import {
  isPhrasingParent,
  type PhrasingParent,
  plainText,
  sourceOf,
  sourceRange,
} from "../../../../web/packages/ui/src/markdown/tree";

export interface TrailingAddressOptions {
  /** 주소 뒤에 이 글자가 있으면 다 온 것으로 본다. */
  readonly ends?: RegExp;
}

export function remarkTrailingAddress({ ends = /\s/ }: TrailingAddressOptions = {}): (
  tree: Root,
  file: { readonly value: unknown },
) => undefined {
  return (tree, file) => {
    const source = sourceOf(file);
    const tail = decoded(source.slice(tailStart(source)));
    const block = lastTextBlock(tree);
    if (tail === "" || block === null) return;
    // 마지막 블록의 줄 안 노드를 뒤에서부터 본다. 공백이 든 글자나 닫힌 모양을 만나면 그 앞의 주소는 이미 다 온 것이다.
    const steps = [{ parent: block, index: block.children.length - 1 }];
    for (let step = steps.at(-1); step !== undefined; step = steps.at(-1)) {
      const { parent, index } = step;
      const child = parent.children[index];
      if (child === undefined) {
        steps.pop();
        continue;
      }
      step.index -= 1;
      if (child.type === "text") {
        if (ends.test(child.value)) return;
      } else if (child.type === "link") {
        if (!isBare(child, source) || !tail.includes(plainText(child))) return;
        parent.children.splice(index, 1, ...child.children);
      } else if (isPhrasingParent(child)) {
        steps.push({ parent: child, index: child.children.length - 1 });
      } else {
        return;
      }
    }
  };
}

const NAMED: Readonly<Record<string, string>> = { amp: "&", colon: ":", period: ".", sol: "/" };

/**
 * 파서가 링크의 글자를 지을 때처럼 문자 참조와 역슬래시 이스케이프를 푼다. `https&#58;//…` 로 온
 * 주소도 파서는 `https://…` 링크로 짓기 때문이다. 이름 참조는 주소에 쓰일 만한 것만 푼다(구현은
 * 파서가 쓰는 해석 함수를 쓴다).
 */
function decoded(text: string): string {
  return text.replace(
    /\\([!-/:-@[-`{-~])|&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-z]+));/g,
    (whole, escaped?: string, decimal?: string, hex?: string, name?: string) => {
      if (escaped !== undefined) return escaped;
      if (name !== undefined) return NAMED[name] ?? whole;
      const code = decimal === undefined ? Number.parseInt(hex ?? "", 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    },
  );
}

/** 원문의 끝에 붙은, 공백이 없는 글의 시작. */
function tailStart(source: string): number {
  let start = source.length;
  while (start > 0 && !/\s/.test(source.charAt(start - 1))) start -= 1;
  return start;
}

/** 글의 마지막 문단, 제목, 표의 칸. 마지막 블록이 코드 블록이나 가로줄이면 null 이다. */
function lastTextBlock(tree: Root): PhrasingParent | null {
  let node: Nodes = tree;
  while (!isPhrasingParent(node)) {
    const last: Nodes | undefined = "children" in node ? node.children.at(-1) : undefined;
    if (last === undefined) return null;
    node = last;
  }
  return node;
}

/** 대괄호나 꺾쇠 없이 쓴 주소의 링크인가. 글자에서 찾아 지은 링크에는 위치가 없다. */
function isBare(link: Link, source: string): boolean {
  const range = sourceRange(link);
  if (range === null) return true;
  const first = source[range.start];
  return first !== "[" && first !== "<";
}
