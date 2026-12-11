// 백업의 요청 함수(ops-backup-upgrade 티켓 10, 명세 "관리 경로"). 공용 운영자 클라이언트만 쓰고 데이터만 돌려준다. 데이터가
// 아니면 RequestFailure 를 던진다. 이 함수들은 SWR 의 fetcher 나 이벤트 처리기에서만 부른다(`api/plugins` 의 머리 설명과 같다).

import type { components } from "@agent-os/api-client";
import { failureOf, unreachable } from "../failure";
import { operatorClient } from "../session";

export type BackupRow = components["schemas"]["Backup"];
export type BackupPage = components["schemas"]["BackupPage"];
export type BackupSummary = components["schemas"]["BackupSummary"];
export type BackupTrigger = components["schemas"]["BackupTrigger"];
export type BackupSchedule = components["schemas"]["BackupSchedule"];
export type BackupScheduleFields = components["schemas"]["BackupScheduleFields"];
export type BackupWarning = components["schemas"]["BackupWarning"];

/**
 * 백업 목록의 한 쪽(`GET /backups`). 시작한 때가 최근인 행이 먼저이고, 요약은 쪽과 상관없이 볼륨 전체의 값이다. 커서가
 * null 이면 첫 쪽이다. null 인 질의는 싣지 않는다(openapi-fetch 가 뺀다).
 */
export async function listBackups(after: string | null): Promise<BackupPage> {
  const { data, error, response } = await operatorClient()
    .GET("/backups", { params: { query: { after } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data;
}

/**
 * '지금 백업'(`POST /backups`). 백업을 시작만 하고 돌아오며(202) 목록에는 잠시 뒤에 만드는 중이거나 끝난 행으로 나타난다.
 * 다른 백업이나 복원이 도는 중이면 409 이고 그 글이 봉투에 든다.
 */
export async function createBackup(): Promise<void> {
  const { error, response } = await operatorClient()
    .POST("/backups")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 백업이나 실패의 기록 하나를 지운다(`DELETE /backups/{name}`). 만드는 중인 것은 409 이고 답은 본문 없는 204 다. */
export async function deleteBackup(name: string): Promise<void> {
  const { error, response } = await operatorClient()
    .DELETE("/backups/{name}", { params: { path: { name } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 백업 예약 전부(`GET /backup-schedules`). 만든 차례이고 쪽을 나누지 않는다. */
export async function listBackupSchedules(): Promise<readonly BackupSchedule[]> {
  const { data, error, response } = await operatorClient()
    .GET("/backup-schedules")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data.schedules;
}

/** 예약 창이 칸 아래에 보일 위반의 글. 서버의 위반(`body.cron`, `body.timezone`, `body.keep`)을 칸으로 옮긴 것이다. */
export interface ScheduleProblems {
  readonly cron?: string;
  readonly timezone?: string;
  readonly keep?: string;
}

/** 만들기와 고치기의 답. 칸의 위반(422)은 던지지 않고 글로 돌려주어 창이 그 칸 아래에 보인다. */
export type ScheduleSave =
  { readonly kind: "saved" } | { readonly kind: "invalid"; readonly problems: ScheduleProblems };

/** 422 의 위반에서 칸마다의 첫 글을 고른다. 칸에 닿지 않는 위반만 있으면 비었다. */
function problemsOf(violations: readonly { field: string; message: string }[]): ScheduleProblems {
  const found = (field: string): string | undefined =>
    violations.find((violation) => violation.field === field)?.message;
  const cron = found("body.cron");
  const timezone = found("body.timezone");
  const keep = found("body.keep");
  return {
    ...(cron === undefined ? {} : { cron }),
    ...(timezone === undefined ? {} : { timezone }),
    ...(keep === undefined ? {} : { keep }),
  };
}

/** 422 가 칸의 위반을 들었으면 그 글을 돌려주고, 아니면 실패를 던진다. */
function invalidOrThrow(status: number, error: unknown): { problems: ScheduleProblems } {
  const failure = failureOf(status, error);
  if (status === 422) {
    const problems = problemsOf(failure.envelope?.violations ?? []);
    if (Object.keys(problems).length > 0) {
      return { problems };
    }
  }
  throw failure;
}

/** 예약을 만든다(`POST /backup-schedules`). 만든 예약은 켜진 채로 선다. 표현식, 시간대, 보관 수가 틀리면 422 다. */
export async function createBackupSchedule(fields: BackupScheduleFields): Promise<ScheduleSave> {
  const { error, response } = await operatorClient()
    .POST("/backup-schedules", { body: fields })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  return response.ok
    ? { kind: "saved" }
    : { kind: "invalid", ...invalidOrThrow(response.status, error) };
}

/** 예약의 표현식과 시간대와 보관 수를 고친다(`PUT /backup-schedules/{id}`). 켜짐은 바뀌지 않는다. */
export async function updateBackupSchedule(
  id: string,
  fields: BackupScheduleFields,
): Promise<ScheduleSave> {
  const { error, response } = await operatorClient()
    .PUT("/backup-schedules/{schedule_id}", {
      params: { path: { schedule_id: id } },
      body: fields,
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  return response.ok
    ? { kind: "saved" }
    : { kind: "invalid", ...invalidOrThrow(response.status, error) };
}

/** 예약을 켜거나 끈다(`PUT /backup-schedules/{id}/enabled`, 204). */
export async function setBackupScheduleEnabled(
  id: string,
  state: { readonly enabled: boolean },
): Promise<void> {
  const { error, response } = await operatorClient()
    .PUT("/backup-schedules/{schedule_id}/enabled", {
      params: { path: { schedule_id: id } },
      body: { enabled: state.enabled },
    })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 예약을 지운다(`DELETE /backup-schedules/{id}`, 204). 그 예약이 만든 백업은 남는다. */
export async function deleteBackupSchedule(id: string): Promise<void> {
  const { error, response } = await operatorClient()
    .DELETE("/backup-schedules/{schedule_id}", { params: { path: { schedule_id: id } } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (!response.ok) {
    throw failureOf(response.status, error);
  }
}

/** 미리 보기의 답. 다음에 도는 때(시간대를 붙인 ISO 8601) 셋이거나, 표현식과 시간대의 위반이다. */
export type SchedulePreview =
  | { readonly kind: "runs"; readonly runs: readonly string[] }
  | { readonly kind: "invalid"; readonly problems: ScheduleProblems };

/** 이 표현식과 시간대로 다음에 도는 세 때(`POST /backup-schedules/preview`). 서버가 센다. */
export async function previewBackupSchedule(
  cron: string,
  timezone: string,
): Promise<SchedulePreview> {
  const { data, error, response } = await operatorClient()
    .POST("/backup-schedules/preview", { body: { cron, timezone } })
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data !== undefined) {
    return { kind: "runs", runs: data.runs };
  }
  return { kind: "invalid", ...invalidOrThrow(response.status, error) };
}

/** '백업' 메뉴 옆에 붙일 경고 하나(`GET /backup-status`). 없으면 null 이다. */
export async function getBackupWarning(): Promise<BackupWarning | null> {
  const { data, error, response } = await operatorClient()
    .GET("/backup-status")
    .catch((cause: unknown) => {
      throw unreachable(cause);
    });
  if (data === undefined) {
    throw failureOf(response.status, error);
  }
  return data.warning;
}
