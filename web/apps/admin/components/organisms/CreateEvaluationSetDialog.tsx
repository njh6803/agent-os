// 빈 평가 세트 만들기 창(answer-eval 티켓 27, 그림 empty·home-a-sets 의 "평가 세트 생성"). 이름 칸 하나다. 이름은 양끝
// 공백을 지운 값을 보내고, 비었거나 100자를 넘으면 보내지 않고 칸 아래에 알린다. 글자 수는 코드 포인트로 센다(서버가 그렇게
// 센다). 입력 칸의 `maxLength` 는 UTF-16 단위로 잘라 이모지가 든 이름이 말없이 잘려 두지 않는다. 겹친 이름(409)은 서버의
// 글을 창 위에 보이고 적은 이름은 남는다.
import { Button, TextField } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";
import type { EvaluationSetVersion } from "../../api/evaluations";
import { describeFailure } from "../../api/failure";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";

/** 서버의 평가 세트 이름 길이 상한(`MAX_NAME_LENGTH`). 넘으면 422 다. */
const MAX_NAME_LENGTH = 100;

/** 보낼 수 없는 이름이면 그 까닭, 보낼 수 있으면 null 이다. `name` 은 양끝 공백을 지운 값이다. */
function problemOf(name: string): string | null {
  if (name === "") {
    return "이름을 적는다";
  }
  return Array.from(name).length > MAX_NAME_LENGTH
    ? `이름은 ${String(MAX_NAME_LENGTH)}자까지다`
    : null;
}

interface CreateEvaluationSetDialogProps {
  readonly onCreate: (name: string) => Promise<EvaluationSetVersion>;
  /** 평가 세트를 만들었다. 이 창은 닫고 그 세트의 화면으로 간다. */
  readonly onCreated: (set: EvaluationSetVersion) => void;
  readonly onClose: () => void;
}

export function CreateEvaluationSetDialog({
  onCreate,
  onCreated,
  onClose,
}: CreateEvaluationSetDialogProps) {
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  // 뒤로 가기는 창이 막지 못한다. 만드는 중에 화면을 떠났으면 응답이 와도 그 세트의 화면으로 끌고 가지 않는다.
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  async function submit(): Promise<void> {
    if (pending) {
      return;
    }
    // 앞 요청의 거절 알림은 이번 누름의 것이 아니다.
    setFailure(null);
    const trimmed = name.trim();
    const found = problemOf(trimmed);
    if (found !== null) {
      setProblem(found);
      return;
    }
    setPending(true);
    try {
      const created = await onCreate(trimmed);
      if (!left.current) {
        onCreated(created);
      }
    } catch (cause) {
      setFailure(cause);
    } finally {
      setPending(false);
    }
  }

  const failureText = failure === null ? null : describeFailure(failure);
  return (
    <Dialog title="평가 세트 생성" onClose={onClose} busy={pending}>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {failureText === null ? null : (
          <FailureAlert
            title="평가 세트를 만들지 못했다"
            message={failureText.message}
            requestId={failureText.requestId}
          />
        )}
        <TextField
          label="이름"
          name="name"
          autoComplete="off"
          value={name}
          help={`${String(MAX_NAME_LENGTH)}자까지. 만든 뒤 항목을 더한다.`}
          error={problem}
          onChange={(value) => {
            setName(value);
            setProblem(null);
          }}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            취소
          </Button>
          <Button type="submit" loading={pending}>
            만들기
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
