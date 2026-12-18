// 사이트를 지울지 묻는 확인 창(portal-admin 티켓 09, 완성 화면 `mk-delete.dc.html`). 제목에 사이트 이름(고정폭)이 서고, 지우면 무엇이
// 사라지는지와 되돌릴 수 없다는 것을 말하고, "취소"와 "지우기"(위험)를 묻는다. 창이 열리면 첫 조작 요소인 "취소"에 포커스가 가고 Esc 도
// 취소다. 지우는 요청은 쓰는 쪽이 받은 처리기(`onDelete`)로 일으킨다. 서버에 직접 묻지 않는다(층 규칙).
//
// 지워지지 않으면 창을 닫지 않고 단추 위에 까닭을 한 줄로 보인다. 지우기가 저장 띠가 없는 화면에서도 눌려, 저장 띠가 알릴 수 없기
// 때문이다. 까닭은 셋이다. 저장 번호가 다르면(다른 계정이 그사이 이 사이트를 고쳤다) "지우기"를 끄고 "취소"만 남긴다. 운영자가 창을
// 닫고 화면을 새로 불러와 고쳐진 값을 본 뒤에 다시 지우게 하려는 것이다. 요청 실패와 로그인이 끝남은 다시 누를 수 있다.
//
// 지워지면 쓰는 쪽이 사이트 목록으로 보낸다. 그때까지 "지우기"는 불러오는 중으로 남고 "취소"는 막힌다.
//
// 창이 떠 있는 동안은 바뀐 칸이 없는 화면에서도 문(`OperatorScreen`)이 본문을 "로그인이 필요하다"로 바꾸지 않게 붙잡아 둔다
// (`useUnsavedHold`). 그러지 않으면 로그인이 끝났다는 답에 창이 통째로 사라져 위의 "로그인이 끝났다" 글을 보일 수 없다. 창을 닫으면
// 자리가 풀려 문이 본래대로 로그인 화면을 그린다.
//
// 저장 번호가 달라 "지우기"가 꺼지면 포커스가 있던 그 단추가 비활성이 되어 포커스가 문서 맨 앞으로 간다. 창의 Tab 가두기는 창 안의
// 키 입력에만 걸려 있어 그 뒤의 Tab 이 창 밖으로 나가므로, 그때 포커스를 "취소"로 옮긴다.
import { Button } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";
import type { DeleteResult } from "../../api/site";
import { useUnsavedHold } from "../../hooks/unsaved";
import { Dialog } from "../molecules/Dialog";

interface DeleteDialogProps {
  readonly name: string;
  /** 지운다. 지워졌다는 답이면 쓰는 쪽이 이 창을 내리며 사이트 목록으로 간다. */
  readonly onDelete: () => Promise<DeleteResult>;
  readonly onCancel: () => void;
}

type Problem = Exclude<DeleteResult["kind"], "deleted">;

function problemText(problem: Problem): string {
  switch (problem) {
    case "conflict":
      return "다른 계정이 이 사이트를 먼저 고쳤다. 창을 닫고 새로 불러온 뒤 다시 지운다.";
    case "failed":
      return "지우지 못했다. 잠시 뒤 다시 지운다.";
    case "signed-out":
      return "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 지운다.";
  }
}

export function DeleteDialog({ name, onDelete, onCancel }: DeleteDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useUnsavedHold(1);
  useEffect(() => {
    if (problem === "conflict") {
      cancel.current?.focus();
    }
  }, [problem]);

  async function remove(): Promise<void> {
    setDeleting(true);
    setProblem(null);
    const result = await onDelete();
    if (result.kind !== "deleted") {
      setDeleting(false);
      setProblem(result.kind);
    }
  }

  return (
    <Dialog
      title={
        <>
          사이트 <span className="font-mono">{name}</span>를 지울까
        </>
      }
      onClose={() => {
        if (!deleting) {
          onCancel();
        }
      }}
    >
      <p className="text-body">
        이 사이트의 위젯 설정과 위젯 테스트 페이지 설정이 지워진다. 이 사이트 이름을 적은 위젯은
        위젯 설정을 받지 못하고, 위젯 테스트 페이지에서도 빠진다. 되돌릴 수 없다.
      </p>
      {problem === null ? null : (
        <p role="alert" className="text-body text-danger">
          {problemText(problem)}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button ref={cancel} variant="secondary" disabled={deleting} onClick={onCancel}>
          취소
        </Button>
        <Button
          variant="danger"
          loading={deleting}
          disabled={problem === "conflict"}
          onClick={() => {
            void remove();
          }}
        >
          지우기
        </Button>
      </div>
    </Dialog>
  );
}
