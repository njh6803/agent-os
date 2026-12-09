"use client";

// 백업 화면(ops-backup-upgrade 명세 "화면"). 시스템 관리자만 연다(권한 `manage_backups`). 관리자가 주소로 열면 서버에 묻지
// 않고 "이 계정으로는 볼 수 없다" 한 줄만 보인다. 백업 목록과 쓰기는 이 화면을 연 계정이 시스템 관리자일 때만 읽는다.
// 백업 중인 것이 끝났는지는 화면이 스스로 다시 읽지 않고 화면 머리의 "새로 고침"으로 안다.

import { useCallback } from "react";
import { useBackupActions, useBackupList } from "../../hooks/queries/backups";
import { useMe } from "../../hooks/queries/session";
import { EmptyLine } from "../molecules/EmptyLine";
import { BackupList } from "../organisms/BackupList";
import { AdminScreen } from "./AdminScreen";
import { readOf } from "./read";

export function BackupsPage() {
  return (
    <AdminScreen current="backups">
      <ConnectedBackups />
    </AdminScreen>
  );
}

/** 지금 계정의 단계로 갈린다. 계정을 읽은 뒤에만 서므로(`AdminScreen`) 단계를 알고 있다. */
function ConnectedBackups() {
  const me = useMe();
  const allowed = me.data?.tier === "system_admin";
  const backups = useBackupList({ active: allowed });
  const { mutate } = backups;
  const reload = useCallback(() => mutate(), [mutate]);
  const actions = useBackupActions(reload);
  if (me.data === undefined) {
    return null;
  }
  if (!allowed) {
    return (
      <EmptyLine icon="lock" iconSize="20">
        이 계정으로는 볼 수 없다
      </EmptyLine>
    );
  }
  return (
    <BackupList
      {...readOf(backups)}
      actions={actions}
      onMore={() => {
        void backups.setSize((size) => size + 1);
      }}
    />
  );
}
