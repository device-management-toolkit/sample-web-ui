/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { formatDate } from '@angular/common'
import { Device, DeviceInfo, MEInterfaceInfo, OSInterfaceInfo } from '../../../models/models'

// Translation key for a fixed value rpc-go reports in English.
export interface PaneLabel {
  key: string
  // Translation key for a note shown under the value, e.g. why the product type is unknown.
  hint?: string
}
// A value is plain text, a yes/no flag, or a label; the template translates the last two.
export type PaneValue = string | boolean | PaneLabel
export interface PaneRow {
  label: string
  value: PaneValue
  // Identifiers (MAC, UUIDs, hashes) render in monospace so similar characters stay distinguishable.
  mono?: boolean
}
export interface PaneSection {
  title: string
  titleParams?: Record<string, string>
  rows: PaneRow[]
  subsections?: PaneSection[]
  // Too long to read as a row, so they get a full-width collapsible panel.
  certHashes?: string[]
}

// UPID keys rpc-go reports; anything else falls back to the raw key.
const UPID_LABELS: Record<string, string> = {
  csmeId: 'devices.discoveredPane.upidCsmeId.value',
  oemId: 'devices.discoveredPane.upidOemId.value',
  oemPlatformIdType: 'devices.discoveredPane.upidOemPlatformIdType.value'
}

// Fixed values rpc-go reports, keyed in lower case. Anything else is shown as reported.
// The TLS modes match the profile page's, so they share its labels.
const TLS_MODE_LABELS: Record<string, string> = {
  server: 'tlsModes.serverAuthOnly.value',
  serverandnontls: 'tlsModes.serverAndNonTls.value',
  mutual: 'tlsModes.mutualTlsOnly.value',
  mutualandnontls: 'tlsModes.mutualAndNonTls.value',
  none: 'devices.discoveredPane.tlsModeNone.value',
  unknown: 'common.unknown.value'
}
const LINK_STATUS_LABELS: Record<string, string> = {
  up: 'devices.discoveredPane.linkStatusUp.value',
  down: 'devices.discoveredPane.linkStatusDown.value'
}
const DHCP_MODE_LABELS: Record<string, string> = {
  active: 'devices.discoveredPane.dhcpModeActive.value',
  passive: 'devices.discoveredPane.dhcpModePassive.value'
}

type RowEntry = [
  string,
  PaneValue | undefined | null,
  boolean?
]

// Product family from the firmware SKU bits rpc-go reports; '' when the SKU is missing.
export function deviceProductType(device: Device): string {
  const skuNum = parseInt(device.deviceInfo?.fwSku ?? '', 10)
  if (isNaN(skuNum)) return ''
  const isISM = (skuNum & 0x10) > 0
  const isVPro = (skuNum & 0x08) > 0
  if (isISM) return 'ISM'
  if (isVPro) return 'vPro'
  return 'non-vPro'
}

// Why a device's product type is unknown, as a translation key; '' when there's nothing to explain.
// A missing SKU is never taken as non-vPro: without admin rights HECI is unreachable even on vPro,
// and when elevated it is also unreachable on vPro hardware whose MEI driver isn't installed.
export function productTypeHint(device: Device): string {
  if (deviceProductType(device)) return ''
  const info = device.deviceInfo
  // Checked first: re-running with admin rights is the fix to try, whatever heciAvailable says.
  if (info?.isElevated === false) return 'devices.productType.hintNotElevated.value'
  if (info?.isElevated === true && info.heciAvailable === false) {
    // Only Windows reports a real driver version; on Linux rpc-go falls back to the kernel release.
    const driverInstalled = !!info.meInterfaceVersion && info.osName?.toLowerCase() === 'windows'
    return driverInstalled
      ? 'devices.productType.hintNoIntelMeWithDriver.value'
      : 'devices.productType.hintNoIntelMe.value'
  }
  return ''
}

// The product type as the Discovered tab and pane show it: the SKU's type, or Unknown (with the reason,
// when there is one) for a device that reported no usable SKU. Shared so the table and pane always agree.
export function discoveredProductType(device: Device): string | PaneLabel {
  const type = deviceProductType(device)
  if (type) return type
  const hint = productTypeHint(device)
  return { key: 'common.unknown.value', ...(hint && { hint }) }
}

export type ControlMode = 'acm' | 'ccm' | 'notActivated' | 'unknown'

// Translation key for a control mode, as the devices table shows it.
export function controlModeKey(mode: ControlMode): string {
  return `devices.controlMode.${mode}.value`
}

// Control mode from the mode text rpc-go reports.
export function deviceControlMode(device: Device): ControlMode {
  const currentMode = device.deviceInfo?.currentMode
  if (currentMode == null) return 'unknown'
  const normalized = currentMode.trim().toLowerCase()
  if (!normalized || normalized === 'not activated' || normalized === 'pre-provisioning state') return 'notActivated'
  if (normalized.includes('admin')) return 'acm'
  if (normalized.includes('client')) return 'ccm'
  return 'unknown'
}

// CLDR puts narrow/no-break spaces in time formats (e.g. before "AM"), which paste as "?"
// in some apps, so swap them for plain spaces.
export function deviceTimestamp(value: Date | string | undefined, locale: string): string {
  return value ? formatDate(value, 'medium', locale).replace(/[\u202F\u00A0]/g, ' ') : ''
}

/**
 * Groups everything rpc-go reported about a device (deviceInfo) into titled sections
 * (platform, Intel AMT, OS, network). Fields the device did not report are left out.
 * productType and controlMode default to the devices table's values, so both show the same label.
 * productType can also be a label, e.g. Unknown when the device reported no SKU.
 */
export function buildDeviceInfoSections(
  device: Device,
  productType: PaneValue = deviceProductType(device),
  controlMode: ControlMode | '' = deviceControlMode(device)
): PaneSection[] {
  const info = device.deviceInfo
  const amtDnsSuffixRow: RowEntry = ['dnsSuffix', device.dnsSuffix]
  if (!info) {
    const amtOnly = prune({
      title: 'devices.discoveredPane.sectionAmt.value',
      rows: rows([['productType', productType], amtDnsSuffixRow])
    })
    return amtOnly ? [amtOnly] : []
  }
  return [
    platformSection(info),
    amtSection(info, productType, controlMode, amtDnsSuffixRow),
    osSection(info),
    networkSection(info)
  ]
    .map((s) => prune(s))
    .filter((s): s is PaneSection => s !== null)
}

function label(raw: string | undefined, labels: Record<string, string>): PaneValue | undefined {
  const key = raw ? labels[raw.trim().toLowerCase()] : undefined
  return key ? { key } : raw
}

// An unrecognised mode keeps its reported text rather than collapsing to "unknown".
function controlModeValue(raw: string | undefined, mode: ControlMode | ''): PaneValue | undefined {
  return raw && mode && mode !== 'unknown' ? { key: controlModeKey(mode) } : raw
}

function amtSection(
  info: DeviceInfo,
  productType: PaneValue,
  controlMode: ControlMode | '',
  dnsSuffixRow: RowEntry
): PaneSection {
  const lms =
    info.lmsInstalled === undefined
      ? undefined
      : info.lmsInstalled && info.lmsVersion
        ? info.lmsVersion
        : info.lmsInstalled
  const upid: PaneRow[] = []
  for (const [key, raw] of Object.entries(info.upid ?? {})) {
    // A null field would otherwise stringify to the text "null" and show as a row.
    if (raw == null) continue
    const value = typeof raw === 'string' ? raw : JSON.stringify(raw)
    if (value) upid.push({ label: UPID_LABELS[key] ?? key, value, mono: key === 'csmeId' })
  }
  return {
    title: 'devices.discoveredPane.sectionAmt.value',
    rows: rows([
      ['productType', productType],
      ['fwVersion', info.fwVersion],
      ['fwBuild', info.fwBuild],
      ['sku', info.fwSku],
      ['amtEnabledInBIOS', info.amtEnabledInBIOS],
      ['currentMode', controlModeValue(info.currentMode, controlMode)],
      ['features', info.features],
      ['ipAddress', info.ipAddress],
      dnsSuffixRow,
      ['dhcpEnabled', info.dhcpEnabled],
      ['tlsMode', label(info.tlsMode, TLS_MODE_LABELS)],
      ['heciAvailable', info.heciAvailable],
      ['meInterfaceVersion', info.meInterfaceVersion],
      ['lms', lms],
      // Without admin rights rpc-go can't read Intel AMT, so this explains any details missing above.
      ['isElevated', info.isElevated]
    ]),
    subsections: [{ title: 'devices.discoveredPane.sectionUpid.value', rows: upid }],
    certHashes: info.certHashes
  }
}

function osSection(info: DeviceInfo): PaneSection {
  return {
    title: 'devices.discoveredPane.sectionOs.value',
    rows: rows([
      ['os', [info.osName, info.osDistro].filter(Boolean).join(' / ')],
      ['osVersion', info.osVersion],
      ['ipAddress', info.osIpAddress],
      ['dnsSuffix', info.dnsSuffixOS],
      ['monitorConnected', info.monitorConnected],
      ['ieee8021xEnabled', info.ieee8021xEnabled]
    ])
  }
}

// Intel AMT and the OS each see the network on their own, so both sets of interfaces are listed.
function networkSection(info: DeviceInfo): PaneSection {
  return {
    title: 'devices.discoveredPane.sectionNetwork.value',
    rows: [],
    subsections: [
      { title: 'devices.discoveredPane.sectionAmt.value', rows: [], subsections: meNetworkSections(info) },
      { title: 'devices.discoveredPane.sectionOs.value', rows: [], subsections: osAdapterSections(info) }
    ]
  }
}

// CPU and adapters sit under platform, matching console's device export.
function platformSection(info: DeviceInfo): PaneSection {
  return {
    title: 'devices.discoveredPane.sectionPlatform.value',
    rows: rows([
      ['cpuModel', info.cpuModel],
      ['ethernetAdapterCount', info.ethernetAdapterCount?.toString()],
      ['wiredAdapters', info.platformAdapters?.wired?.join(', ')],
      ['wirelessAdapters', info.platformAdapters?.wireless?.join(', ')]
    ])
  }
}

function meNetworkSections(info: DeviceInfo): PaneSection[] {
  const iface = (title: string, net?: MEInterfaceInfo): PaneSection => ({
    title,
    rows: net
      ? rows([
          ['ipAddress', net.ipAddress],
          [
            'macAddress',
            net.macAddress,
            true
          ],
          ['dhcpEnabled', net.dhcpEnabled],
          ['dhcpMode', label(net.dhcpMode, DHCP_MODE_LABELS)],
          ['linkStatus', label(net.linkStatus, LINK_STATUS_LABELS)]
        ])
      : []
  })
  return [
    iface('common.wired.value', info.meNetwork?.wired),
    iface('common.wireless.value', info.meNetwork?.wireless)
  ]
}

function osAdapterSections(info: DeviceInfo): PaneSection[] {
  const adapter = (title: string, net: OSInterfaceInfo): PaneSection => ({
    title,
    titleParams: { name: net.name ?? '' },
    rows: rows([
      ['ipAddress', net.ipAddress],
      [
        'macAddress',
        net.macAddress,
        true
      ],
      ['dhcpEnabled', net.dhcpEnabled],
      ['linkStatus', label(net.linkStatus, LINK_STATUS_LABELS)]
    ])
  })
  const wired = (info.osNetwork?.wired ?? []).map((n) => adapter('devices.discoveredPane.sectionOsWired.value', n))
  const wireless = info.osNetwork?.wireless
    ? [adapter('devices.discoveredPane.sectionOsWireless.value', info.osNetwork.wireless)]
    : []
  return [...wired, ...wireless]
}

// Drops subsections (at any depth) that ended up with nothing to show, then the section itself if it is empty.
function prune(section: PaneSection): PaneSection | null {
  const subsections = section.subsections?.map((sub) => prune(sub)).filter((sub): sub is PaneSection => sub !== null)
  const empty =
    !section.rows.length && !subsections?.length && !section.certHashes?.length && !section.titleParams?.['name']
  return empty ? null : { ...section, subsections }
}

// Devices report different subsets of fields, so empty values are dropped rather than shown blank.
function rows(entries: RowEntry[]): PaneRow[] {
  return entries
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(
      ([
        key,
        value,
        mono
      ]) => ({
        label: `devices.discoveredPane.${key}.value`,
        value: value as PaneValue,
        mono
      })
    )
}
