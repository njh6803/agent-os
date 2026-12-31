// 평가 항목 하나를 더하거나 고치는 창(answer-eval 티켓 18, 그림 set-item, 명세 "그린 화면과 달라지는 것"의 `set-item` 줄). "목록에
// 반영"은 서버에 저장하지 않고 고친 항목을 창 밖의 목록에 돌려준다. 틀린 값은 서버가 저장할 때 422 로 가린다(명세 "파일을 올리는
// 길").
//
// 근거는 여럿이라 줄마다 문서 이름과 구절을 둔다. 도구와 글귀는 한 줄에 하나씩 적고, 고치지 않은 칸은 저장된 목록을 그대로 돌려준다
// (줄바꿈이 든 글귀가 쪼개지지 않게). 고친 도구와 글귀 칸은 줄의 양끝 공백을 지우고 빈 줄을 뺀다. 항목 번호와 유형의 양끝 공백도
// 지운다. 요지가 비면 그 검사는 없는 것이다.

import { Button, IconButton, TextField } from "@agent-os/ui";
import { useRef, useState, type ReactNode } from "react";
import type { EvaluationItem } from "../../api/evaluations";
import { Dialog } from "../molecules/Dialog";

interface EvidenceRow {
  readonly key: number;
  readonly document: string;
  readonly passage: string;
}

/** 적은 글을 목록으로 읽는다. 적은 것을 바꾸지 않았으면 앞의 목록 그대로다. */
function listOf(text: string, before: readonly string[]): string[] {
  return text === before.join("\n")
    ? [...before]
    : text
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== "");
}

interface EvaluationItemDialogProps {
  /** 고치는 항목. 새 항목이면 null 이다. */
  readonly item: EvaluationItem | null;
  readonly onApply: (item: EvaluationItem) => void;
  readonly onClose: () => void;
}

export function EvaluationItemDialog({ item, onApply, onClose }: EvaluationItemDialogProps) {
  const [id, setId] = useState(item?.id ?? "");
  const [type, setType] = useState(item?.type ?? "");
  const [request, setRequest] = useState(item?.request ?? "");
  const nextKey = useRef(item?.evidence.length ?? 0);
  const [evidence, setEvidence] = useState<readonly EvidenceRow[]>(
    (item?.evidence ?? []).map((one, key) => ({ key, ...one })),
  );
  const [criterion, setCriterion] = useState(item?.criterion ?? "");
  const [requiredTools, setRequiredTools] = useState((item?.tools.required ?? []).join("\n"));
  const [forbiddenTools, setForbiddenTools] = useState((item?.tools.forbidden ?? []).join("\n"));
  const [requiredPhrases, setRequiredPhrases] = useState((item?.phrases.required ?? []).join("\n"));
  const [forbiddenPhrases, setForbiddenPhrases] = useState(
    (item?.phrases.forbidden ?? []).join("\n"),
  );

  function changeEvidence(key: number, change: Partial<Omit<EvidenceRow, "key">>): void {
    setEvidence((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  function apply(): void {
    onApply({
      id: id.trim(),
      type: type.trim() === "" ? null : type.trim(),
      request,
      // 둘 다 빈 줄은 뺀다. 한쪽만 적은 줄은 그대로 보내고 서버가 저장할 때 판정한다.
      evidence: evidence
        .filter((row) => row.document !== "" || row.passage !== "")
        .map(({ document, passage }) => ({ document, passage })),
      criterion: criterion.trim() === "" ? null : criterion,
      tools: {
        required: listOf(requiredTools, item?.tools.required ?? []),
        forbidden: listOf(forbiddenTools, item?.tools.forbidden ?? []),
      },
      phrases: {
        required: listOf(requiredPhrases, item?.phrases.required ?? []),
        forbidden: listOf(forbiddenPhrases, item?.phrases.forbidden ?? []),
      },
    });
  }

  return (
    <Dialog title={item === null ? "항목 추가" : "항목 수정"} onClose={onClose}>
      <div className="flex flex-wrap gap-4">
        <div className="min-w-0 flex-1">
          <TextField label="항목 번호" value={id} onChange={setId} />
        </div>
        <div className="min-w-0 flex-1">
          <TextField label="유형" optional value={type} onChange={setType} />
        </div>
      </div>
      <TextField
        label="에이전트에게 보낼 요청"
        variant="multi"
        rows={2}
        value={request}
        onChange={setRequest}
      />
      <section className="flex flex-col" aria-label="검사">
        <div className="flex flex-col pb-3">
          <h3 className="text-body font-semibold">검사</h3>
          <p className="text-small text-text-muted">
            쓸 것만 펴서 적는다. 비워 둔 검사는 하지 않는다.
          </p>
        </div>
        <Check
          title="문서 근거"
          note="검색 결과에 이 근거가 있는지와 답이 이 문서를 출처로 적었는지 본다."
          open={(item?.evidence.length ?? 0) > 0}
        >
          {evidence.map((row, index) => (
            <fieldset
              key={row.key}
              aria-label={`근거 ${String(index + 1)}`}
              className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-small font-medium">{`근거 ${String(index + 1)}`}</span>
                <IconButton
                  icon="x"
                  label={`근거 ${String(index + 1)} 지우기`}
                  size="s"
                  onClick={() => {
                    setEvidence((rows) => rows.filter((one) => one.key !== row.key));
                  }}
                />
              </div>
              <TextField
                label="기대하는 근거의 문서 이름"
                value={row.document}
                onChange={(document) => {
                  changeEvidence(row.key, { document });
                }}
              />
              <TextField
                label="문서에 있어야 하는 구절"
                variant="multi"
                rows={2}
                value={row.passage}
                onChange={(passage) => {
                  changeEvidence(row.key, { passage });
                }}
              />
            </fieldset>
          ))}
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                const key = nextKey.current++;
                setEvidence((rows) => [...rows, { key, document: "", passage: "" }]);
              }}
            >
              근거 추가
            </Button>
          </div>
        </Check>
        <Check
          title="판정 기준"
          note="판정 모델과 사람이 답을 이것에 견준다."
          open={(item?.criterion ?? "") !== ""}
        >
          <TextField
            label="기대하는 답의 요지"
            variant="multi"
            rows={3}
            value={criterion}
            onChange={setCriterion}
          />
        </Check>
        <Check
          title="도구 호출"
          note="꼭 불러야 하는 도구와 부르면 안 되는 도구"
          open={(item?.tools.required.length ?? 0) + (item?.tools.forbidden.length ?? 0) > 0}
        >
          <TextField
            label="꼭 불러야 하는 도구"
            variant="multi"
            rows={2}
            help="한 줄에 하나씩 적는다."
            value={requiredTools}
            onChange={setRequiredTools}
          />
          <TextField
            label="부르면 안 되는 도구"
            variant="multi"
            rows={2}
            help="한 줄에 하나씩 적는다."
            value={forbiddenTools}
            onChange={setForbiddenTools}
          />
        </Check>
        <Check
          title="답의 글귀"
          note="답에 들어 있어야 하는 말과 있으면 안 되는 말"
          open={(item?.phrases.required.length ?? 0) + (item?.phrases.forbidden.length ?? 0) > 0}
        >
          <TextField
            label="들어 있어야 하는 말"
            variant="multi"
            rows={2}
            help="한 줄에 하나씩 적는다."
            value={requiredPhrases}
            onChange={setRequiredPhrases}
          />
          <TextField
            label="있으면 안 되는 말"
            variant="multi"
            rows={2}
            help="한 줄에 하나씩 적는다."
            value={forbiddenPhrases}
            onChange={setForbiddenPhrases}
          />
        </Check>
      </section>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          취소
        </Button>
        <Button variant="primary" onClick={apply}>
          목록에 반영
        </Button>
      </div>
    </Dialog>
  );
}

/** 펴고 접는 검사 묶음 하나. `open` 은 처음 열 때의 값이다. */
function Check({
  title,
  note,
  open,
  children,
}: {
  readonly title: string;
  readonly note: string;
  readonly open: boolean;
  readonly children: ReactNode;
}) {
  return (
    <details open={open} className="border-t border-border py-3">
      <summary className="min-h-6 cursor-pointer text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring">
        <span className="font-medium">{title}</span>{" "}
        <span className="text-small text-text-muted">{note}</span>
      </summary>
      <div className="flex flex-col gap-3 pt-3">{children}</div>
    </details>
  );
}
