/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideTranslateService } from '@ngx-translate/core'
import { DiscoveredDevicePaneComponent } from './discovered-device-pane.component'
import { PaneValue } from '../device-info-sections/device-info-sections'
import { Device, DeviceInfo } from '../../../models/models'

describe('DiscoveredDevicePaneComponent', () => {
  let fixture: ComponentFixture<DiscoveredDevicePaneComponent>
  let component: DiscoveredDevicePaneComponent

  const baseDevice: Device = {
    hostname: 'lab-pc-07',
    friendlyName: '',
    icon: 1,
    connectionStatus: false,
    guid: '4c4c4544-0042-3510-8048-b4c04f4d3633',
    tags: [],
    mpsInstance: '',
    mpsusername: '',
    tenantId: '',
    dnsSuffix: ''
  }

  const render = (device: Device): void => {
    fixture.componentRef.setInput('device', device)
    fixture.componentRef.setInput('productType', 'vPro')
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DiscoveredDevicePaneComponent],
      providers: [provideTranslateService()]
    }).compileComponents()
    fixture = TestBed.createComponent(DiscoveredDevicePaneComponent)
    component = fixture.componentInstance
  })

  it('shows an empty message and an Unknown product type when the device reported no details', () => {
    fixture.componentRef.setInput('device', baseDevice)
    fixture.componentRef.setInput('productType', '')
    fixture.detectChanges()
    expect(component.sections()).toEqual([
      {
        title: 'devices.discoveredPane.sectionAmt.value',
        rows: [
          expect.objectContaining({
            label: 'devices.discoveredPane.productType.value',
            value: { key: 'devices.productType.unknown.value' }
          })
        ]
      }
    ])
    const empty = fixture.nativeElement.querySelectorAll('[data-cy="discoveredPaneEmpty"]')
    expect(empty.length).toBe(1)
    expect(fixture.nativeElement.textContent).toContain('devices.productType.unknown.value')
  })

  it('does not show the empty message when the device reported details', () => {
    render({
      ...baseDevice,
      deviceInfo: { fwVersion: '', fwBuild: '', fwSku: '16392', currentMode: '', features: '', ipAddress: '' }
    })
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneEmpty"]')).toBeNull()
  })

  it('shows an error instead of the empty message when loading the latest details failed', () => {
    fixture.componentRef.setInput('loadError', true)
    render(baseDevice)
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneError"]')).toBeTruthy()
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneEmpty"]')).toBeNull()
  })

  it('keeps the cached details visible alongside the load error', () => {
    fixture.componentRef.setInput('loadError', true)
    render({
      ...baseDevice,
      deviceInfo: { fwVersion: '16.1.30', fwBuild: '', fwSku: '', currentMode: '', features: '', ipAddress: '' }
    })
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneError"]')).toBeTruthy()
    expect(component.sections().length).toBe(1)
  })

  it('shows no error when loading succeeded', () => {
    render(baseDevice)
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneError"]')).toBeNull()
  })

  it('shows the AMT DNS suffix when the API returns it', () => {
    render({
      ...baseDevice,
      dnsSuffix: 'corp.example.com',
      deviceInfo: { fwVersion: '16.1.30', fwBuild: '', fwSku: '', currentMode: '', features: '', ipAddress: '' }
    })
    const row = component.sections()[0].rows.find((r) => r.label === 'devices.discoveredPane.dnsSuffix.value')
    expect(row?.value).toBe('corp.example.com')
  })

  it('shows the AMT DNS suffix even when no other details were reported', () => {
    render({ ...baseDevice, dnsSuffix: 'corp.example.com' })
    const sections = component.sections()
    expect(sections.length).toBe(1)
    expect(sections[0].title).toBe('devices.discoveredPane.sectionAmt.value')
    expect(sections[0].rows.map((r) => [r.label, r.value])).toEqual([
      ['devices.discoveredPane.productType.value', 'vPro'],
      ['devices.discoveredPane.dnsSuffix.value', 'corp.example.com']
    ])
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneEmpty"]')).toBeNull()
  })

  it('leaves out the AMT DNS suffix when none is returned', () => {
    render({
      ...baseDevice,
      deviceInfo: { fwVersion: '16.1.30', fwBuild: '', fwSku: '', currentMode: '', features: '', ipAddress: '' }
    })
    expect(component.sections()[0].rows.map((r) => r.label)).not.toContain('devices.discoveredPane.dnsSuffix.value')
  })

  it('formats discovery timestamps with plain spaces so they copy cleanly', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        firstDiscovered: new Date(2026, 9, 29, 10, 11, 32),
        lastSynced: '2026-10-29T10:13:32' as unknown as Date
      }
    })
    const host: HTMLElement = fixture.nativeElement
    const first = host.querySelector('[data-cy="discoveredPaneFirstDiscovered"]')?.textContent?.trim()
    const last = host.querySelector('[data-cy="discoveredPaneLastSynced"]')?.textContent?.trim()
    expect(first).toBe('Oct 29, 2026, 10:11:32 AM')
    expect(last).toBe('Oct 29, 2026, 10:13:32 AM')
    expect(component.firstDiscovered()).not.toMatch(/[\u202F\u00A0]/)
  })

  it('drops fields the device did not report', () => {
    render({
      ...baseDevice,
      deviceInfo: { fwVersion: '16.1.30', fwBuild: '', fwSku: '16392', currentMode: '', features: '', ipAddress: '' }
    })
    const amt = component.sections()[0]
    expect(amt.title).toBe('devices.discoveredPane.sectionAmt.value')
    expect(amt.rows.map((r) => r.label)).toEqual([
      'devices.discoveredPane.productType.value',
      'devices.discoveredPane.fwVersion.value',
      'devices.discoveredPane.sku.value'
    ])
  })

  it('keeps false flags instead of treating them as missing', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        amtEnabledInBIOS: false,
        lmsInstalled: false
      }
    })
    const rows = component.sections()[0].rows
    expect(rows).toContainEqual(
      expect.objectContaining({ label: 'devices.discoveredPane.amtEnabledInBIOS.value', value: false })
    )
    expect(rows).toContainEqual(expect.objectContaining({ label: 'devices.discoveredPane.lms.value', value: false }))
  })

  it('shows the LMS version when LMS is installed', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        lmsInstalled: true,
        lmsVersion: '2410.5.0.0'
      }
    })
    expect(component.sections()[0].rows).toContainEqual(
      expect.objectContaining({ label: 'devices.discoveredPane.lms.value', value: '2410.5.0.0' })
    )
  })

  it.each([
    [
      'linux',
      'Ubuntu 24.04 LTS',
      'linux / Ubuntu 24.04 LTS'
    ],
    [
      'linux',
      undefined,
      'linux'
    ],
    [
      undefined,
      'Ubuntu 24.04 LTS',
      'Ubuntu 24.04 LTS'
    ],
    [
      undefined,
      undefined,
      undefined
    ]
  ])('shows reported OS name %s and distribution %s without dropping either', (osName, osDistro, expected) => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        osName,
        osDistro
      }
    })
    const osRow = component
      .sections()
      .find((section) => section.title === 'devices.discoveredPane.sectionOs.value')
      ?.rows.find((row) => row.label === 'devices.discoveredPane.os.value')
    expect(osRow?.value).toBe(expected)
    if (expected) expect(fixture.nativeElement.textContent).toContain(expected)
  })

  it('shows Unknown for the product type when the device reported no SKU', () => {
    fixture.componentRef.setInput('device', {
      ...baseDevice,
      deviceInfo: { fwVersion: '', fwBuild: '', fwSku: '', currentMode: '', features: '', ipAddress: '', cpuModel: 'x' }
    })
    fixture.componentRef.setInput('productType', '')
    fixture.detectChanges()
    const amt = component.sections().find((s) => s.title === 'devices.discoveredPane.sectionAmt.value')
    expect(amt?.rows[0]).toEqual(
      expect.objectContaining({
        label: 'devices.discoveredPane.productType.value',
        value: { key: 'devices.productType.unknown.value' }
      })
    )
    expect(fixture.nativeElement.textContent).toContain('devices.productType.unknown.value')
  })

  // The devices table passes an empty type for these, so the pane shows Unknown and says why.
  const renderWithoutType = (info: Partial<DeviceInfo>): void => {
    fixture.componentRef.setInput('device', {
      ...baseDevice,
      deviceInfo: { fwVersion: '', fwBuild: '', fwSku: '', currentMode: '', features: '', ipAddress: '', ...info }
    })
    fixture.componentRef.setInput('productType', '')
    fixture.detectChanges()
  }
  const productTypeRow = () =>
    component.sections().find((s) => s.title === 'devices.discoveredPane.sectionAmt.value')?.rows[0]

  it.each([
    [
      'an elevated run found no HECI',
      { heciAvailable: false, isElevated: true },
      'devices.productType.hintNoIntelMe.value'
    ],
    [
      'rpc-go ran without admin rights',
      { heciAvailable: false, isElevated: false },
      'devices.productType.hintNotElevated.value'
    ]
  ])('shows Unknown with a hint when the device reported no SKU and %s', (_, info, hint) => {
    renderWithoutType(info)
    expect(productTypeRow()).toEqual(
      expect.objectContaining({
        label: 'devices.discoveredPane.productType.value',
        value: { key: 'devices.productType.unknown.value', hint }
      })
    )
    expect(fixture.nativeElement.querySelector('[data-cy="deviceInfoHint"]')?.textContent?.trim()).toBe(hint)
  })

  it('shows Unknown for the product type when the SKU is not a number', () => {
    renderWithoutType({ fwSku: 'notanumber' })
    expect(productTypeRow()).toEqual(expect.objectContaining({ value: { key: 'devices.productType.unknown.value' } }))
    expect(fixture.nativeElement.querySelector('[data-cy="deviceInfoHint"]')).toBeNull()
  })

  it('shows the reported product type when the device reported a SKU', () => {
    render({
      ...baseDevice,
      deviceInfo: { fwVersion: '', fwBuild: '', fwSku: '16392', currentMode: '', features: '', ipAddress: '' }
    })
    const amt = component.sections().find((s) => s.title === 'devices.discoveredPane.sectionAmt.value')
    expect(amt?.rows[0]).toEqual(
      expect.objectContaining({ label: 'devices.discoveredPane.productType.value', value: 'vPro' })
    )
    expect(fixture.nativeElement.textContent).not.toContain('devices.productType.unknown.value')
  })

  it('shows whether discovery ran elevated and could reach the MEI driver', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        heciAvailable: true,
        meInterfaceVersion: '6.17.0-29-generic',
        isElevated: false
      }
    })
    fixture.componentRef.setInput('productType', '')
    fixture.detectChanges()
    const amt = component.sections()[0]
    expect(amt.title).toBe('devices.discoveredPane.sectionAmt.value')
    expect(amt.rows).toEqual([
      expect.objectContaining({ label: 'devices.discoveredPane.productType.value' }),
      expect.objectContaining({ label: 'devices.discoveredPane.heciAvailable.value', value: true }),
      expect.objectContaining({ label: 'devices.discoveredPane.meInterfaceVersion.value', value: '6.17.0-29-generic' }),
      expect.objectContaining({ label: 'devices.discoveredPane.isElevated.value', value: false })
    ])
    const cells = Array.from(
      fixture.nativeElement.querySelectorAll('[data-cy="deviceInfoValue"]') as NodeListOf<HTMLElement>
    )
    // No SKU from a run without admin rights, so the type shows as Unknown and says why.
    expect(cells[0].querySelector('[data-cy="deviceInfoHint"]')?.textContent?.trim()).toBe(
      'devices.productType.hintNotElevated.value'
    )
    const values = cells.map((value) => value.textContent?.replace(/\s+/g, ' ').trim())
    expect(values).toEqual([
      'devices.productType.unknown.value devices.productType.hintNotElevated.value',
      'common.yes.value',
      '6.17.0-29-generic',
      'common.no.value'
    ])
  })

  it('translates the fixed TLS, DHCP and link values rpc-go reports and keeps unrecognised ones as reported', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        tlsMode: 'Server',
        meNetwork: {
          wired: { dhcpMode: 'passive', linkStatus: 'up' },
          wireless: { dhcpMode: 'active', linkStatus: 'Dormant' }
        }
      }
    })
    const [amt, network] = component.sections()
    expect(amt.rows).toContainEqual(
      expect.objectContaining({
        label: 'devices.discoveredPane.tlsMode.value',
        value: { key: 'tlsModes.serverAuthOnly.value' }
      })
    )
    const [wired, wireless] = network.subsections?.[0].subsections ?? []
    expect(wired.rows.map((r) => r.value)).toEqual([
      { key: 'devices.discoveredPane.dhcpModePassive.value' },
      { key: 'devices.discoveredPane.linkStatusUp.value' }
    ])
    expect(wireless.rows.map((r) => r.value)).toEqual([
      { key: 'devices.discoveredPane.dhcpModeActive.value' },
      'Dormant'
    ])
    const text = fixture.nativeElement.textContent as string
    expect(text).toContain('tlsModes.serverAuthOnly.value')
    expect(text).toContain('Dormant')
    expect(text).not.toContain('[object Object]')
  })

  it('shows control mode with the devices table label, or as reported when the table has none for it', () => {
    const device: Device = {
      ...baseDevice,
      deviceInfo: { fwVersion: '', fwBuild: '', fwSku: '', currentMode: 'not activated', features: '', ipAddress: '' }
    }
    const controlModeRow = (): PaneValue | undefined =>
      component.sections()[0].rows.find((r) => r.label === 'devices.discoveredPane.currentMode.value')?.value

    fixture.componentRef.setInput('controlMode', 'notActivated')
    render(device)
    expect(controlModeRow()).toEqual({ key: 'devices.controlMode.notActivated.value' })

    fixture.componentRef.setInput('controlMode', 'unknown')
    fixture.detectChanges()
    expect(controlModeRow()).toBe('not activated')
  })

  it('orders sections platform, AMT, OS, network and nests UPID and interfaces as subsections', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '16.1.30',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        upid: { csmeId: '4A45A39C5ED9462082510000', oemPlatformIdType: 'Not Set (0)', oemId: '' },
        certHashes: ['e7685634', 'eb04cf5e'],
        osDistro: 'Ubuntu 24.04 LTS',
        cpuModel: 'Intel(R) Core(TM) Ultra 7 165H',
        meNetwork: { wired: { ipAddress: '10.0.0.12', macAddress: 'a4:bb:6d:01:02:03' } },
        osNetwork: { wired: [{ name: 'eth0', ipAddress: '10.0.0.40' }] },
        platformAdapters: { wired: ['Intel I219-LM'] }
      }
    })
    const [
      platform,
      amt,
      os,
      network
    ] = component.sections()
    expect(component.sections().map((s) => s.title)).toEqual([
      'devices.discoveredPane.sectionPlatform.value',
      'devices.discoveredPane.sectionAmt.value',
      'devices.discoveredPane.sectionOs.value',
      'devices.discoveredPane.sectionNetwork.value'
    ])

    // Empty UPID parts are dropped; the CSME ID is an identifier, so it renders monospace.
    const upid = amt.subsections?.[0]
    expect(upid?.title).toBe('devices.discoveredPane.sectionUpid.value')
    expect(upid?.rows.find((r) => r.label === 'devices.discoveredPane.upidOemId.value')).toBeUndefined()
    expect(upid?.rows.find((r) => r.label === 'devices.discoveredPane.upidCsmeId.value')?.mono).toBe(true)
    expect(amt.certHashes).toEqual(['e7685634', 'eb04cf5e'])

    // The processor is platform hardware, not part of the OS.
    expect(os.rows.map((r) => r.label)).not.toContain('devices.discoveredPane.cpuModel.value')
    expect(platform.rows.map((r) => r.label)).toContain('devices.discoveredPane.cpuModel.value')

    // Network groups interfaces by who reported them; ones with nothing reported (AMT wireless here) are dropped.
    const [amtNet, osNet] = network.subsections ?? []
    expect(amtNet.title).toBe('devices.discoveredPane.sectionAmt.value')
    expect(amtNet.subsections?.map((s) => s.title)).toEqual(['common.wired.value'])
    expect(osNet.title).toBe('devices.discoveredPane.sectionOs.value')
    expect(osNet.subsections?.map((s) => s.title)).toEqual(['devices.discoveredPane.sectionOsWired.value'])
    expect(osNet.subsections?.[0].titleParams).toEqual({ name: 'eth0' })
  })

  it('drops a network group when none of its interfaces reported anything', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        osNetwork: { wired: [{ name: 'eth0', ipAddress: '10.0.0.40' }] }
      }
    })
    const network = component.sections().find((s) => s.title === 'devices.discoveredPane.sectionNetwork.value')
    expect(network?.subsections?.map((s) => s.title)).toEqual(['devices.discoveredPane.sectionOs.value'])
  })

  it.each(['wired', 'wireless'] as const)(
    'preserves a name-only %s adapter but prunes unnamed empty adapters',
    (kind) => {
      for (const name of ['eth0', '']) {
        render({
          ...baseDevice,
          deviceInfo: {
            fwVersion: '',
            fwBuild: '',
            fwSku: '',
            currentMode: '',
            features: '',
            ipAddress: '',
            osNetwork: kind === 'wired' ? { wired: [{ name }] } : { wireless: { name } }
          }
        })
        const network = component.sections().find((s) => s.title === 'devices.discoveredPane.sectionNetwork.value')
        if (name) {
          expect(network?.subsections).toHaveLength(1)
          const adapters = network?.subsections?.[0].subsections
          expect(adapters).toHaveLength(1)
          expect(adapters?.[0].titleParams).toEqual({ name })
          expect(adapters?.[0].rows).toEqual([])
          expect(fixture.nativeElement.querySelector('h5')).not.toBeNull()
        } else {
          expect(network).toBeUndefined()
        }
      }
    }
  )

  it('shows certificate hashes in a collapsed panel', () => {
    render({
      ...baseDevice,
      deviceInfo: {
        fwVersion: '',
        fwBuild: '',
        fwSku: '',
        currentMode: '',
        features: '',
        ipAddress: '',
        certHashes: ['aa', 'bb']
      }
    })
    const panel = fixture.nativeElement.querySelector('[data-cy="discoveredPaneCertHashes"]')
    expect(panel).toBeTruthy()
    expect(panel.classList).not.toContain('mat-expanded')
    expect(panel.textContent).toContain('(2)')
  })

  it('shows the GUID under the hostname', () => {
    render(baseDevice)
    expect(fixture.nativeElement.querySelector('[data-cy="discoveredPaneGuid"]').textContent.trim()).toBe(
      baseDevice.guid
    )
  })

  it('emits closed from the close button and on Escape', () => {
    render(baseDevice)
    const closed = vi.fn()
    component.closed.subscribe(closed)
    fixture.nativeElement.querySelector('[data-cy="discoveredPaneClose"]').click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toHaveBeenCalledTimes(2)
  })

  it('moves focus to the device name when it opens', () => {
    render(baseDevice)
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('[data-cy="discoveredPaneTitle"]'))
  })

  describe('adopt button', () => {
    const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('[data-cy="discoveredPaneAdopt"]')
    const reason = (): Element | null => fixture.nativeElement.querySelector('[data-cy="discoveredPaneAdoptReason"]')

    it('emits adopt when the device is eligible', () => {
      const emitted = vi.fn()
      component.adopt.subscribe(emitted)
      render({ ...baseDevice, management: { eligible: true } })
      expect(button().disabled).toBe(false)
      button().click()
      expect(emitted).toHaveBeenCalledTimes(1)
    })

    it('is disabled with the reason shown when the device is not eligible', () => {
      render({ ...baseDevice, management: { eligible: false, reason: 'unsupported' } })
      expect(button().disabled).toBe(true)
      expect(reason()).toBeTruthy()
    })

    it('shows the reason above the general explainer', () => {
      render({ ...baseDevice, management: { eligible: false, reason: 'notActivated' } })
      const explainer: Element = fixture.nativeElement.querySelector('.status-explainer')
      expect(reason()!.compareDocumentPosition(explainer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it.each([
      ['not activated', { eligible: false, reason: 'notActivated' }],
      ['capability unknown', { eligible: false, reason: 'unknown' }],
      ['Console gave no answer', undefined]
    ])('is disabled with the reason shown when the device is %s', (_label, management) => {
      render({ ...baseDevice, management } as Device)
      expect(button().disabled).toBe(true)
      expect(reason()).toBeTruthy()
    })
  })
})
