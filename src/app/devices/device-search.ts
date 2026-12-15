/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Device } from '../../models/models'

// A value the search matched, with where it sits in the device record (e.g. deviceInfo.osDistro).
export interface SearchMatch {
  key: string
  value: string
}

// Record fields each table column shows, so a match there is already visible (and highlighted) in the row.
export const COLUMN_FIELDS: Record<string, string[]> = {
  hostname: ['hostname', 'friendlyName'],
  guid: ['guid'],
  tags: ['tags']
}

// Search terms are matched trimmed and case-insensitively everywhere (table, tooltip, pane).
export function normalizeSearchTerm(term: string): string {
  return term.trim().toLowerCase()
}

// The table's default filter turns nested objects into "[object Object]", so nothing rpc-go
// reported in deviceInfo (OS, CPU, MACs, adapters) could be found. Search every value instead.
// needle is normalized (normalizeSearchTerm).
export function deviceMatchesFilter(device: Device, needle: string): boolean {
  return anyLeaf(device, (value) => value.toLowerCase().includes(needle))
}

// The matching values whose fields are not shown in the row, so the row can say why it matched.
export function matchingFields(device: Device, needle: string, shownFields: ReadonlySet<string>): SearchMatch[] {
  if (!needle) return []
  return leaves(device)
    .filter(([key, value]) => !shownFields.has(key.split(/[.[]/)[0]) && value.toLowerCase().includes(needle))
    .map(([key, value]) => ({ key, value }))
}

// Stops at the first match; unlike leaves() it builds no paths, since filtering runs on every row.
function anyLeaf(value: unknown, test: (value: string) => boolean): boolean {
  if (value === null || value === undefined) return false
  if (typeof value === 'object') return Object.values(value).some((v) => anyLeaf(v, test))
  return test(String(value))
}

// Every primitive value in the record with its path: a.b for objects, a[0] for arrays.
function leaves(value: unknown, path = ''): [string, string][] {
  if (value === null || value === undefined) return []
  if (Array.isArray(value)) return value.flatMap((item, i) => leaves(item, `${path}[${i}]`))
  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k))
  }
  return [[path, String(value)]]
}
