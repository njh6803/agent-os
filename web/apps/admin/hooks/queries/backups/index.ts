// 백업의 SWR 훅(ops-backup-upgrade 티켓 10). 컴포넌트는 useSWR 이나 요청 함수를 직접 부르지 않고 이 훅을 쓴다. 읽기 정책은
// 다른 도메인과 함께 쓰는 `READ` 이고, 백업 중인 것이 끝났는지 알려고 저절로 다시 읽지 않는다(명세 "화면". 화면 머리의
// "새로 고침"이 그 일을 한다). 401 은 요청 함수 아래의 갱신 규칙이 받는다(`api/session`). 이 훅들은 로그인한 화면 안에서만
// 선다. `AdminScreen` 이 "지금 누구인지"를 읽은 뒤에 그린다.

import { useMemo } from "react";
import useSWR, { type SWRResponse } from "swr";
import useSWRInfinite, { type SWRInfiniteResponse } from "swr/infinite";
import {
  type BackupPage,
  type BackupSchedule,
  type BackupScheduleFields,
  type BackupWarning,
  type SchedulePreview,
  type ScheduleSave,
  createBackup,
  createBackupSchedule,
  deleteBackup,
  deleteBackupSchedule,
  getBackupWarning,
  listBackupSchedules,
  listBackups,
  previewBackupSchedule,
  setBackupScheduleEnabled,
  updateBackupSchedule,
} from "../../../api/backups";
import { READ } from "../admin";

/** SWR 키. 쪽은 커서로 갈린다. 계정이 바뀌면 화면을 새로 불러와 캐시가 남지 않으므로 계정은 싣지 않는다. */
export const backupKeys = {
  page: (after: string | null) => ["backups", after] as const,
  schedules: ["backup-schedules"] as const,
  status: ["backup-status"] as const,
};

/**
 * 백업 예약 전부. `active` 가 거짓이면 부르지 않는다(관리자가 주소로 연 백업 화면). 예약은 운영자가 손으로 만드는 것이라
 * 수가 적어 쪽을 나누지 않는다. 읽기 정책은 목록과 같다.
 */
export function useBackupSchedules({
  active,
}: {
  readonly active: boolean;
}): SWRResponse<readonly BackupSchedule[], unknown> {
  return useSWR(active ? backupKeys.schedules : null, () => listBackupSchedules(), READ);
}

/**
 * '백업' 메뉴 옆의 경고 하나(`GET /backup-status`). 메뉴가 백업 목록과 예약 목록을 모두 읽지 않으려고 경로를 따로 둔다.
 * 시스템 관리자 계정이 있는 모든 화면의 탐색이 읽고(`AdminScreen`), 백업 화면의 머리 알림도 같은 키를 쓴다. `active` 가
 * 거짓이면 부르지 않는다. 읽기 정책은 목록과 같아 시간이 흐르는 것만으로 다시 읽지 않는다.
 */
export function useBackupWarning({
  active,
}: {
  readonly active: boolean;
}): SWRResponse<BackupWarning | null, unknown> {
  return useSWR(active ? backupKeys.status : null, () => getBackupWarning(), READ);
}

/**
 * 지금 보일 경고. 경고를 다시 읽다 실패하면 SWR 은 옛 값을 그대로 들고 있으므로, 실패한 동안은 경고가 없는 것으로 읽어 옛
 * 알림과 세모를 지운다(`web-admin.md` 의 "다시 읽다 실패하면"). 경고를 모르는 것이 경고가 있다는 것은 아니라서 실패 알림은
 * 따로 세우지 않는다. 아직 읽지 못한 때도 경고가 없는 것으로 읽는다.
 */
export function shownWarning(
  status: Pick<SWRResponse<BackupWarning | null, unknown>, "data" | "error">,
): BackupWarning | null {
  return status.error === undefined ? (status.data ?? null) : null;
}

/**
 * 백업 목록. `active` 가 거짓이면 부르지 않는다. 백업 화면은 시스템 관리자만 열 수 있어서(권한 `manage_backups`) 관리자가
 * 주소로 열었을 때는 서버에 묻지 않는다. 쪽을 잇고 다시 읽는 방식은 대화 목록과 같다. 새로 고침과 포커스와 더 보기는 본 쪽을
 * 모두 차례로 다시 읽어, 그 사이 새로 생기거나 지워진 행 때문에 옛 커서로 겹쳐 보이지 않는다.
 */
export function useBackupList({
  active,
}: {
  readonly active: boolean;
}): SWRInfiniteResponse<BackupPage, unknown> {
  return useSWRInfinite(
    (index: number, previous: BackupPage | null) => {
      if (!active) {
        return null;
      }
      if (index === 0) {
        return backupKeys.page(null);
      }
      return previous === null || previous.next_cursor === null
        ? null
        : backupKeys.page(previous.next_cursor);
    },
    ([, after]) => listBackups(after),
    { ...READ, revalidateAll: true },
  );
}

/** 백업 화면의 쓰기 둘. 응답 뒤에 목록을 다시 읽고, 그것이 끝나야 돌아온다. 실패해도 다시 읽고 실패를 그대로 던진다. */
export interface BackupActions {
  /** '지금 백업'. */
  readonly start: () => Promise<void>;
  /** 이름의 백업이나 실패의 기록을 지운다. */
  readonly remove: (name: string) => Promise<void>;
}

/** `reload` 는 목록을 다시 읽는다(`useBackupList` 의 `mutate`). */
export function useBackupActions(reload: () => Promise<unknown>): BackupActions {
  return useMemo(() => {
    // mutate 는 다시 읽기의 실패를 던지지 않고 그 키의 error 로 둔다. 그래서 이 finally 가 try 의 실패를 덮지 않는다.
    async function after(request: () => Promise<void>): Promise<void> {
      try {
        await request();
      } finally {
        await reload();
      }
    }
    return {
      start: () => after(createBackup),
      remove: (name) => after(() => deleteBackup(name)),
    };
  }, [reload]);
}

/** 예약 표의 쓰기들과 예약 창의 미리 보기. 쓰기는 응답 뒤에 화면이 읽는 것들을 다시 읽고, 그것이 끝나야 돌아온다. */
export interface ScheduleActions {
  readonly create: (fields: BackupScheduleFields) => Promise<ScheduleSave>;
  readonly update: (id: string, fields: BackupScheduleFields) => Promise<ScheduleSave>;
  readonly setEnabled: (id: string, enabled: boolean) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
  /** 이 표현식과 시간대로 다음에 도는 세 때를 서버에 묻는다. 아무것도 바꾸지 않아 다시 읽지 않는다. */
  readonly preview: (cron: string, timezone: string) => Promise<SchedulePreview>;
}

/**
 * `reload` 는 예약 표와 백업 목록과 경고를 다시 읽는다. 예약을 바꾸면 경고와 다음 실행이 달라지므로 표만이 아니라 셋을 읽는다.
 * 쓰기가 실패해도 다시 읽고 실패를 그대로 던진다(`useBackupActions` 와 같다).
 */
export function useScheduleActions(reload: () => Promise<unknown>): ScheduleActions {
  return useMemo(() => {
    async function after<T>(request: () => Promise<T>): Promise<T> {
      try {
        return await request();
      } finally {
        await reload();
      }
    }
    return {
      create: (fields) => after(() => createBackupSchedule(fields)),
      update: (id, fields) => after(() => updateBackupSchedule(id, fields)),
      setEnabled: (id, enabled) => after(() => setBackupScheduleEnabled(id, { enabled })),
      remove: (id) => after(() => deleteBackupSchedule(id)),
      preview: previewBackupSchedule,
    };
  }, [reload]);
}
