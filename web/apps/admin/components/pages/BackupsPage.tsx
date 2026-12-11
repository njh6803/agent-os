"use client";

// 백업 화면(ops-backup-upgrade 명세 "화면"). 시스템 관리자만 연다(권한 `manage_backups`). 관리자가 주소로 열면 서버에 묻지
// 않고 "이 계정으로는 볼 수 없다" 한 줄만 보인다. 백업 목록, 백업 예약, 경고와 쓰기는 이 화면을 연 계정이 시스템 관리자일 때만
// 읽는다. 백업 중인 것이 끝났는지는 화면이 스스로 다시 읽지 않고 화면 머리의 "새로 고침"으로 안다.
//
// 목록과 예약과 경고는 한 화면의 것이라 새로 고침과 쓰기가 셋을 함께 다시 읽는다. 예약을 바꾸면 경고와 다음 실행이 달라지고,
// 백업을 지우거나 시작하면 가장 최근 예약 백업의 결과(경고)가 달라질 수 있기 때문이다. 경고는 탐색의 '백업' 항목 옆 세모와 같은
// 값이다(`AdminScreen`이 같은 열쇠로 읽는다).

import { useCallback, useMemo } from "react";
import {
  useBackupActions,
  useBackupList,
  useBackupSchedules,
  shownWarning,
  useBackupWarning,
  useScheduleActions,
} from "../../hooks/queries/backups";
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
  const schedules = useBackupSchedules({ active: allowed });
  const status = useBackupWarning({ active: allowed });
  const { mutate: reloadBackups } = backups;
  const { mutate: reloadSchedules } = schedules;
  const { mutate: reloadStatus } = status;
  const reload = useCallback(
    () => Promise.all([reloadBackups(), reloadSchedules(), reloadStatus()]),
    [reloadBackups, reloadSchedules, reloadStatus],
  );
  const backupActions = useBackupActions(reload);
  const scheduleActions = useScheduleActions(reload);
  const actions = useMemo(
    () => ({ ...backupActions, schedules: scheduleActions }),
    [backupActions, scheduleActions],
  );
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
      {...readOf({
        data: backups.data,
        error: backups.error,
        isValidating: backups.isValidating || schedules.isValidating,
        mutate: reload,
      })}
      schedules={{ data: schedules.data, error: schedules.error }}
      warning={shownWarning(status)}
      actions={actions}
      onMore={() => {
        void backups.setSize((size) => size + 1);
      }}
    />
  );
}
