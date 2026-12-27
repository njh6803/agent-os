// 로그인 서버 지우기의 두 창(portal-login-admin 티켓 09, 완성 화면 `mk-dialogs.dc.html`). 화면이 아는 쓰는 사이트가 있으면 "지울 수 없다"
// 창이 그 사이트로 가는 링크를 보이고, 없으면 "지울까" 창이 묻는다. 지우는 사이에 사이트가 그 항목을 골라 서버가 `in_use` 로 거절하면
// 창이 "지울 수 없다"로 바뀌고 서버가 답한 사이트를 보인다. 지우는 요청은 받은 처리기(`onDelete`)로 일으킨다(층 규칙).
//
// 저장 번호가 다른 것, 요청 실패, 로그인이 끝남의 처리와 창이 떠 있는 동안 화면을 붙잡는 것(`useUnsavedHold`)은 사이트 지우기 창
// (`DeleteDialog`)과 같다.
import { Button } from "@agent-os/ui";
import { useEffect, useRef, useState } from "react";
import type { DeleteLoginServerResult } from "../../api/operator";
import { useUnsavedHold } from "../../hooks/unsaved";
import { sitePath } from "../../lib/paths";
import { Dialog } from "../molecules/Dialog";
import { TextLink } from "../molecules/TextLink";

interface LoginServerDeleteDialogProps {
  readonly name: string;
  /** 화면이 읽어 둔 쓰는 사이트. */
  readonly sites: readonly string[];
  /** 지운다. 지워졌다는 답이면 쓰는 쪽이 목록으로 간다. */
  readonly onDelete: () => Promise<DeleteLoginServerResult>;
  readonly onCancel: () => void;
}

type Problem = "conflict" | "failed" | "signed-out";

const PROBLEM_TEXT: Readonly<Record<Problem, string>> = {
  conflict: "다른 계정이 이 로그인 서버를 먼저 고쳤다. 창을 닫고 새로 불러온 뒤 다시 지운다.",
  failed: "지우지 못했다. 잠시 뒤 다시 지운다.",
  "signed-out": "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 지운다.",
};

function CannotDeleteDialog({
  name,
  sites,
  onClose,
}: {
  readonly name: string;
  readonly sites: readonly string[];
  readonly onClose: () => void;
}) {
  return (
    <Dialog
      title={
        <>
          로그인 서버 <span className="font-mono">{name}</span>를 지울 수 없다
        </>
      }
      onClose={onClose}
    >
      <p className="text-body">
        아래 사이트 {sites.length}개가 쓰고 있다. 사이트에서 다른 로그인 서버를 고르거나 비운 뒤에
        지운다.
      </p>
      <ul className="flex list-disc flex-col gap-1 pl-4 text-body">
        {sites.map((site) => (
          <li key={site} className="font-mono text-mono">
            <TextLink href={sitePath(site)}>{site}</TextLink>
          </li>
        ))}
      </ul>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Dialog>
  );
}

function AskDeleteDialog({
  name,
  onDelete,
  onInUse,
  onCancel,
}: {
  readonly name: string;
  readonly onDelete: () => Promise<DeleteLoginServerResult>;
  readonly onInUse: (sites: readonly string[]) => void;
  readonly onCancel: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  // "지우기"가 꺼지면 포커스가 있던 그 단추가 비활성이 되어 Tab 이 창 밖으로 나가므로 "취소"로 옮긴다.
  useEffect(() => {
    if (problem === "conflict") {
      cancel.current?.focus();
    }
  }, [problem]);

  async function remove(): Promise<void> {
    setDeleting(true);
    setProblem(null);
    const result = await onDelete();
    switch (result.kind) {
      case "deleted":
        // 쓰는 쪽이 목록으로 보낸다. 그때까지 "지우기"는 불러오는 중으로 남고 "취소"는 막힌다.
        return;
      case "in-use":
        onInUse(result.sites);
        return;
      default:
        setDeleting(false);
        setProblem(result.kind);
    }
  }

  return (
    <Dialog
      title={
        <>
          로그인 서버 <span className="font-mono">{name}</span>를 지울까
        </>
      }
      onClose={() => {
        if (!deleting) {
          onCancel();
        }
      }}
    >
      <p className="text-body">저장해 둔 비밀 값도 함께 지워진다. 되돌릴 수 없다.</p>
      {problem === null ? null : (
        <p role="alert" className="text-body text-danger">
          {PROBLEM_TEXT[problem]}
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

export function LoginServerDeleteDialog({
  name,
  sites,
  onDelete,
  onCancel,
}: LoginServerDeleteDialogProps) {
  const [found, setFound] = useState<readonly string[] | null>(null);
  useUnsavedHold(1);
  const usedBy = found ?? sites;
  return usedBy.length > 0 ? (
    <CannotDeleteDialog name={name} sites={usedBy} onClose={onCancel} />
  ) : (
    <AskDeleteDialog name={name} onDelete={onDelete} onInUse={setFound} onCancel={onCancel} />
  );
}
