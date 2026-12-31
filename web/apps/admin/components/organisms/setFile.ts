// 평가 세트 파일과 판의 글(answer-eval 티켓 17): 브라우저가 파일을 읽어 보내기 전에 막는 것과, 서버가 준 칸의 경로와 판 번호를
// 화면의 말로 옮기는 것.

/** 파일의 상한. 넘는 파일은 브라우저가 보내기 전에 알린다(명세 "파일을 올리는 길"). */
export const MAX_FILE_BYTES = 500_000;

export const NOT_UTF8 = "UTF-8로 저장한 파일이 아니다. 편집기에서 UTF-8로 다시 저장한다";

export const UNREADABLE = "파일을 읽지 못했다. 옮기거나 바꾸지 않았는지 보고 다시 고른다";

/** 보낼 글이거나 보내지 못하는 까닭이다. */
export type FileText =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "unsent"; readonly reason: string };

/** 파일을 글로 읽는다. 크기가 넘거나 읽지 못하거나 UTF-8 이 아니면 까닭을 준다. */
export async function readFileText(file: File): Promise<FileText> {
  if (file.size > MAX_FILE_BYTES) {
    return {
      kind: "unsent",
      reason: `파일은 500,000바이트까지다. 고른 파일은 ${file.size.toLocaleString("en-US")}바이트다`,
    };
  }
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    return { kind: "unsent", reason: UNREADABLE };
  }
  try {
    return { kind: "text", text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { kind: "unsent", reason: NOT_UTF8 };
  }
}

/** 마지막 숫자를 읽은 소리에 받침이 있는가(0, 1, 3, 6, 7, 8). */
function endsInConsonant(number: number): boolean {
  return [0, 1, 3, 6, 7, 8].includes(number % 10);
}

/** 수 뒤의 "이"나 "가". */
export function subjectParticle(number: number): string {
  return endsInConsonant(number) ? "이" : "가";
}

/** 수 뒤의 "은"이나 "는". */
export function topicParticle(number: number): string {
  return endsInConsonant(number) ? "은" : "는";
}

/** 수 뒤의 "을"이나 "를". */
export function objectParticle(number: number): string {
  return endsInConsonant(number) ? "을" : "를";
}

/** 판 번호 뒤의 "(으)로". 마지막 숫자를 읽은 소리에 받침이 있고 ㄹ 이 아니면(0, 3, 6) "으로"다. */
export function versionWithParticle(version: number): string {
  const particle = [0, 3, 6].includes(version % 10) ? "으로" : "로";
  return `판 ${String(version)}${particle}`;
}

/** 평가 항목과 파일의 칸을 부르는 말. 틀린 줄과 항목의 검사 이름이 함께 쓴다. */
export const FIELD_LABELS = {
  id: "항목 번호",
  type: "유형",
  request: "요청",
  criterion: "판정 기준",
  evidence: "문서 근거",
  tools: "도구 호출",
  phrases: "답의 글귀",
  settings: "설정",
} as const;

/** 읽는 법의 칸과 부르는 말. 설정 화면이 이 차례로 보인다. */
export const READING_FIELDS = [
  { key: "tool", label: "검색 도구" },
  { key: "document", label: "문서 이름이 든 칸" },
  { key: "text", label: "본문이 든 칸" },
  { key: "title", label: "제목이 든 칸" },
  { key: "updated_at", label: "갱신일이 든 칸" },
  { key: "source_line", label: "답의 출처 줄 모양" },
] as const;

const EVIDENCE_PART = { document: "문서 이름", passage: "구절" } as const;

const TOOLS_PART = {
  required: "꼭 불러야 하는 도구",
  forbidden: "부르면 안 되는 도구",
} as const;

const PHRASES_PART = {
  required: "들어 있어야 하는 말",
  forbidden: "있으면 안 되는 말",
} as const;

function lookup<K extends string>(table: Record<K, string>, key: string): string | undefined {
  return Object.entries<string>(table).find(([name]) => name === key)?.[1];
}

/** 묶음 안의 칸을 "<묶음>의 <칸>"으로 부른다. 모르는 칸은 파일에 적힌 이름 그대로 붙인다. */
function partOf(group: string, part: string | undefined, label: string | undefined): string {
  return part === undefined ? group : `${group}의 ${label ?? part}`;
}

/**
 * 틀린 줄의 칸(`evidence.0.passage` 같은 점으로 이은 경로)을 화면의 말로 옮긴다. 줄 전체의 문제면 "줄 전체"다. 모르는 칸(칸
 * 이름의 오타)은 적힌 이름이 남아야 어디가 틀렸는지 알 수 있다.
 */
export function fieldLabel(field: string | null): string {
  if (field === null) {
    return "줄 전체";
  }
  const [head = "", second, third] = field.split(".");
  const top = lookup(FIELD_LABELS, head);
  if (top === undefined) {
    return field;
  }
  if (second === undefined) {
    return top;
  }
  if (head === "evidence") {
    const nth = `${top} ${String(Number(second) + 1)}`;
    return partOf(nth, third, third === undefined ? undefined : lookup(EVIDENCE_PART, third));
  }
  if (head === "tools") {
    return lookup(TOOLS_PART, second) ?? field;
  }
  if (head === "phrases") {
    return lookup(PHRASES_PART, second) ?? field;
  }
  if (head === "settings") {
    if (second === "judging_instructions") {
      return "판정 지시문";
    }
    if (second !== "reading") {
      return field;
    }
    return partOf("읽는 법", third, READING_FIELDS.find((one) => one.key === third)?.label);
  }
  return field;
}
