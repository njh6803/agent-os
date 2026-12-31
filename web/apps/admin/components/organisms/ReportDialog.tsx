// 평가 보고서를 내려받는 창(answer-eval 티켓 23, 그림 report). 결과 화면과 견주기 화면이 함께 쓴다. 형식 셋(HTML, 마크다운,
// JSON)과 질문과 답의 글을 실을지를 고른다. 처음 고른 것은 HTML 이고 글은 싣지 않는다(명세 "보고서 파일"). 판정이 없는 답이
// 있으면 그 수를 알린다. 받은 파일은 서버가 준 이름으로 저장하고 창을 닫는다. 받지 못하면 창이 열린 채 그 글이 선다.
import { Alert, Button } from "@agent-os/ui";
import { useId, useState } from "react";
import type { DownloadReport, ReportFormat } from "../../api/evaluations";
import { describeFailure } from "../../api/failure";
import { saveTextFile } from "../atoms/saveTextFile";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";

const FORMATS = [
  { value: "html", label: "HTML", note: "브라우저로 여는 문서 하나다. 화면의 숫자와 표를 담는다." },
  { value: "markdown", label: "마크다운", note: "같은 내용을 마크다운 글로 담는다." },
  { value: "json", label: "JSON", note: "숫자를 다른 프로그램에서 읽을 때 쓴다." },
] as const satisfies readonly { value: ReportFormat; label: string; note: string }[];

const TEXTS_NOTE =
  "켜면 질문과 답이 파일에 실리고, JSON에는 모델이 지은 검색어도 실린다. 끄면 숫자와 항목 번호만 실린다. 공개하면 안 되는 문서의 글이 답에 들어 있을 수 있다.";

const CONTROL =
  "m-1 size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

interface ChoiceProps {
  readonly type: "radio" | "checkbox";
  readonly name: string;
  readonly label: string;
  readonly note: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

/** 기본 입력 하나와 그 이름과 설명. */
function Choice({ type, name, label, note, checked, onChange }: ChoiceProps) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className="flex items-start gap-2">
      <input
        id={id}
        type={type}
        name={name}
        checked={checked}
        aria-describedby={noteId}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
        className={CONTROL}
      />
      <div className="flex min-w-0 flex-col">
        <label htmlFor={id} className="text-body font-medium">
          {label}
        </label>
        <span id={noteId} className="text-small text-text-muted">
          {note}
        </span>
      </div>
    </div>
  );
}

/** 판정이 없는 답을 알리는 글. 무엇을 센 수인지는 부르는 화면이 안다. */
export interface ReportNotice {
  readonly title: string;
  readonly body: string;
}

interface ReportDialogProps {
  /** 알릴 것이 없으면 null 이다. */
  readonly notice: ReportNotice | null;
  readonly onDownload: DownloadReport;
  readonly onClose: () => void;
}

export function ReportDialog({ notice, onDownload, onClose }: ReportDialogProps) {
  const name = useId();
  const [format, setFormat] = useState<ReportFormat>("html");
  const [texts, setTexts] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);

  async function download(): Promise<void> {
    if (pending) {
      return;
    }
    setPending(true);
    setFailure(null);
    try {
      const file = await onDownload({ format, texts });
      saveTextFile(file.file_name, file.media_type, file.text);
    } catch (cause) {
      setFailure(cause);
      return;
    } finally {
      setPending(false);
    }
    onClose();
  }

  const failureText = failure === null ? null : describeFailure(failure);
  return (
    <Dialog title="평가 보고서 내려받기" onClose={onClose} busy={pending}>
      {failureText === null ? null : (
        <FailureAlert
          title="보고서를 내려받지 못했다"
          message={failureText.message}
          requestId={failureText.requestId}
        />
      )}
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-body font-medium">파일의 꼴</legend>
        {FORMATS.map((one) => (
          <Choice
            key={one.value}
            type="radio"
            name={name}
            label={one.label}
            note={one.note}
            checked={format === one.value}
            onChange={() => {
              setFormat(one.value);
            }}
          />
        ))}
      </fieldset>
      <div className="border-t border-border pt-4">
        <Choice
          type="checkbox"
          name={`${name}-texts`}
          label="질문과 답의 글도 싣는다"
          note={TEXTS_NOTE}
          checked={texts}
          onChange={setTexts}
        />
      </div>
      {notice === null ? null : (
        <Alert tone="info" title={notice.title}>
          {notice.body}
        </Alert>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={pending} onClick={onClose}>
          취소
        </Button>
        <Button
          variant="primary"
          loading={pending}
          onClick={() => {
            void download();
          }}
        >
          내려받기
        </Button>
      </div>
    </Dialog>
  );
}
