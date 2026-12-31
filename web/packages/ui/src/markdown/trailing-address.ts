// 아직 덜 온 글의 맨 끝에 붙은 주소를 링크가 아니라 글자로 두는 변환(ADR 0075 결정 "덜 온 모양은 끝부분만 감춘다",
// answer-streaming 명세 "덜 온 모양을 감추는 규칙").
//
// 대괄호 없이 쓴 주소(`https://…`, `www.…`)는 모양만 보고 덜 온 것을 알 수 없다. `https://www.example.co.kr` 을 쓰는 도중에는
// `https://www.example.co` 라는 다른 사이트의 주소가 된다. 그래서 주소와 글의 끝 사이에 공백, 줄바꿈, 닫힌 태그 같은 것이
// 없으면 파서가 지은 링크를 벗겨 글자만 남긴다. 다 온 답에는 이 변환을 끼우지 않는다. 닫는 괄호가 뒤에 와도 끝난 것으로 보지 않는다. `)` 에서
// 누를 수 있게 된 주소가 바로 뒤에 글자가 오면 도로 글자가 되기 때문이다.
//
// `[글](주소)` 와 `<주소>` 는 닫는 기호가 있어 여기서 다루지 않는다. 덜 온 것은 `settled.ts` 가 감춘다. 부품의 변환
// (`plugin.ts`)이 주소를 자르고 번호를 위첨자로 바꾼 뒤에 돈다(`options.ts`의 `ARRIVING_PLUGINS`). 그 변환이 새로 지은 링크에는
// 원문의 위치가 없어 대괄호 없이 쓴 주소로 보고, `[글](주소)` 의 링크는 위치가 남아 있다.
import type { Link, Nodes, Root } from "mdast";
import { isPhrasingParent, type PhrasingParent, plainText, sourceOf, sourceRange } from "./tree";

/**
 * 원문의 끝 토막이 문자 참조나 역슬래시 이스케이프를 담으면, 파서가 지은 링크의 글자(`https&#58;//…` 는 `https://…`)와
 * 원문이 글자로는 맞지 않는다. 풀어서 맞대지 않고 끝 토막의 주소로 본다. 링크를 벗기는 쪽이라 다른 주소가 눌리지 않고, 뒤에
 * 공백이 오면 다시 링크가 된다.
 */
const UNCOMPARABLE = /[&\\]/;

export function remarkTrailingAddress(): (
  tree: Root,
  file: { readonly value: unknown },
) => undefined {
  return (tree, file) => {
    const source = sourceOf(file);
    // `/\S*$/` 는 시작 자리마다 다시 맞춰 보아 긴 글에서 제곱으로 느려진다. 나누는 것은 글 길이에 비례한다.
    const tail = source.split(/\s/).at(-1) ?? "";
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
        if (/\s/.test(child.value)) return;
      } else if (child.type === "link") {
        const inTail = tail.includes(plainText(child)) || UNCOMPARABLE.test(tail);
        if (!isBare(child, source) || !inTail) return;
        parent.children.splice(index, 1, ...child.children);
      } else if (isPhrasingParent(child)) {
        steps.push({ parent: child, index: child.children.length - 1 });
      } else {
        return;
      }
    }
  };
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
