/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Device } from '../../models/models'

export type ConnectionType = 'CIRA' | 'Direct'

type ConnectionSource = Pick<Device, 'connectionType' | 'mpsusername' | 'deviceInfo'>

// Mirrors Console's server-side rule: a device registered with MPS credentials
// reaches Console over CIRA, anything else is managed directly. Rows that
// predate the connectionType field fall back to the MPS username. A discovered
// device with neither has no connection type yet, so it is left blank.
export function connectionTypeOf(device: ConnectionSource | null | undefined): ConnectionType | '' {
  if (device == null) return ''
  if (device.connectionType === 'CIRA' || device.connectionType === 'Direct') return device.connectionType
  if (device.mpsusername) return 'CIRA'
  return device.deviceInfo?.discovered === true ? '' : 'Direct'
}

export function isCIRADevice(device: ConnectionSource | null | undefined): boolean {
  return connectionTypeOf(device) === 'CIRA'
}

// Prefers the productType stored on the device record. Servers that predate the
// field do not send it, so the firmware SKU bits reported by the device are the
// fallback.
export function productTypeOf(device: Pick<Device, 'productType' | 'deviceInfo'> | null | undefined): string {
  if (device == null) return ''
  if (device.productType) return device.productType
  const skuNum = parseInt(device.deviceInfo?.fwSku ?? '', 10)
  if (isNaN(skuNum)) return ''
  if ((skuNum & 0x10) > 0) return 'ISM'
  if ((skuNum & 0x08) > 0) return 'vPro'
  return 'non-vPro'
}
