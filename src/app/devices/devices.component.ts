/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { SelectionModel } from '@angular/cdk/collections'
import { Directionality } from '@angular/cdk/bidi'
import { Overlay, OverlayRef } from '@angular/cdk/overlay'
import { TemplatePortal } from '@angular/cdk/portal'
import {
  AfterViewInit,
  Component,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  ViewContainerRef,
  computed,
  inject,
  signal
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { MatDialog } from '@angular/material/dialog'
import { MatPaginator, PageEvent } from '@angular/material/paginator'
import { MatSelectChange, MatSelect } from '@angular/material/select'
import { MatSnackBar } from '@angular/material/snack-bar'
import { Router, RouterModule } from '@angular/router'
import {
  catchError,
  concatMap,
  debounceTime,
  defaultIfEmpty,
  delay,
  expand,
  finalize,
  map,
  switchMap
} from 'rxjs/operators'
import { EMPTY, forkJoin, from, Observable, of, Subject, Subscription, throwError } from 'rxjs'
import { Device, DeviceFilterStatus, PageEventOptions, PowerState } from '../../models/models'
import { AddDeviceComponent } from '../shared/add-device/add-device.component'
import SnackbarDefaults from '../shared/config/snackBarDefault'
import { DevicesService } from './devices.service'
import { AreYouSureDialogComponent } from '../shared/are-you-sure/are-you-sure.component'
import { DeviceEditTagsComponent } from './edit-tags/edit-tags.component'
import { caseInsensitiveCompare } from '../../utils'
import { environment } from '../../environments/environment'
import { AddDeviceEnterpriseComponent } from '../shared/add-device-enterprise/add-device-enterprise.component'
import { connectionTypeOf, productTypeOf } from '../shared/device-connection'
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component'
import { MatChipSet, MatChip } from '@angular/material/chips'
import { MatCheckbox } from '@angular/material/checkbox'
import {
  MatTable,
  MatColumnDef,
  MatHeaderCellDef,
  MatHeaderCell,
  MatCellDef,
  MatCell,
  MatHeaderRowDef,
  MatHeaderRow,
  MatRowDef,
  MatRow,
  MatTableDataSource
} from '@angular/material/table'
import { MatOption } from '@angular/material/core'
import { ReactiveFormsModule, FormsModule } from '@angular/forms'
import { MatFormField, MatHint, MatLabel, MatPrefix } from '@angular/material/form-field'
import { MatProgressBar } from '@angular/material/progress-bar'
import { MatTooltip } from '@angular/material/tooltip'
import { MatIcon } from '@angular/material/icon'
import { MatButton, MatIconButton } from '@angular/material/button'
import { MatToolbar } from '@angular/material/toolbar'
import { MatSort, MatSortHeader, Sort } from '@angular/material/sort'
import { MatInput } from '@angular/material/input'
import { MatTabGroup, MatTab, MatTabLabel } from '@angular/material/tabs'
import { MatDivider } from '@angular/material/divider'
import { MatCard, MatCardContent } from '@angular/material/card'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { DiscoveredDevicePaneComponent } from './discovered-device-pane/discovered-device-pane.component'
import { HighlightDirective } from '../shared/highlight/highlight.directive'
import { COLUMN_FIELDS, deviceMatchesFilter, matchingFields, normalizeSearchTerm, SearchMatch } from './device-search'
import { controlModeKey, deviceControlMode } from './device-info-sections/device-info-sections'
import { adoptEligibility } from './adopt-eligibility'

@Component({
  selector: 'app-devices',
  templateUrl: './devices.component.html',
  styleUrls: ['./devices.component.scss'],
  imports: [
    MatInput,
    MatToolbar,
    MatButton,
    MatPrefix,
    MatIcon,
    MatSort,
    MatSortHeader,
    MatIconButton,
    MatTooltip,
    MatProgressBar,
    MatFormField,
    MatLabel,
    MatSelect,
    ReactiveFormsModule,
    FormsModule,
    MatOption,
    MatTable,
    MatColumnDef,
    MatHeaderCellDef,
    MatHeaderCell,
    MatCheckbox,
    MatCellDef,
    MatCell,
    MatChipSet,
    MatChip,
    MatHeaderRowDef,
    MatHeaderRow,
    MatRowDef,
    MatRow,
    MatPaginator,
    MatHint,
    RouterModule,
    MatTabGroup,
    MatTab,
    MatTabLabel,
    MatDivider,
    MatCard,
    MatCardContent,
    TranslatePipe,
    EmptyStateComponent,
    DiscoveredDevicePaneComponent,
    HighlightDirective
  ]
})
export class DevicesComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly snackBar = inject(MatSnackBar)
  private readonly dialog = inject(MatDialog)
  private readonly devicesService = inject(DevicesService)
  public readonly router = inject(Router)
  private readonly translate = inject(TranslateService)
  private readonly overlay = inject(Overlay)
  private readonly viewContainerRef = inject(ViewContainerRef)
  private readonly directionality = inject(Directionality)

  public devices: MatTableDataSource<Device> = new MatTableDataSource<Device>()

  public totalCount = signal(0)
  public isLoading = signal(true)
  public tags = signal<string[]>([])
  public filteredTags = signal<string[]>([])
  // What is typed in the search box; the table highlights where it matches.
  public readonly searchTerm = signal('')
  // The devices on the current page, so search matches recompute when they change.
  private readonly pageDevices = signal<Device[]>([])
  // Matches found on later pages, shown after this page's so a search fills the page.
  private readonly laterMatches = signal<Device[]>([])
  // Later pages are being searched to fill the page with matches.
  public readonly isSearchingMore = signal(false)
  private fillRequest?: Subscription
  private readonly searchChanged = new Subject<void>()
  private searchPageReloadPending = false
  // Managed tab only: per device, the matched values not shown in its row, as tooltip text.
  public readonly searchMatchTooltips = computed<Record<string, string>>(() => {
    const needle = normalizeSearchTerm(this.searchTerm())
    if (!needle || this.isDiscoveredTab) return {}
    const shownFields = new Set(this.displayedColumns.flatMap((column) => COLUMN_FIELDS[column] ?? []))
    const tooltips: Record<string, string> = {}
    for (const device of [...this.pageDevices(), ...this.laterMatches()]) {
      const matches = matchingFields(device, needle, shownFields)
      if (matches.length) tooltips[device.guid] = searchMatchTooltip(matches, this.translate)
    }
    return tooltips
  })
  // Labels the table works out for a device rather than storing; searched only where their column shows.
  private readonly columnLabels: Record<string, (device: Device) => string> = {
    productType: (device) => productTypeOf(device),
    controlMode: (device) => this.translate.instant(controlModeKey(deviceControlMode(device))),
    // The cell's text: the type and, for a CIRA device, its translated state.
    connectionType: (device) => {
      const type = connectionTypeOf(device)
      const state = this.getConnectionState(device)
      return state ? `${type} · ${this.translateConnectionStatus(state === 'connected')}` : type
    }
  }
  // Per-device state that changes after the list has loaded, keyed by guid.
  public readonly powerStateByGuid = signal<Record<string, number>>({})
  public readonly statusMessageByGuid = signal<Record<string, string>>({})
  public readonly tagsByGuid = signal<Record<string, string[]>>({})
  public selectedDevices: SelectionModel<Device>
  public bulkActionResponses: any[] = []
  public isTrue = false
  public powerStates: any
  public isCloudMode: boolean = environment.cloud

  // Discovered/Managed tabs are a console-only concept. Managed is tab 0 (shown
  // first) since Discovered requires rpc-go v3, which isn't released yet.
  public activeTab = signal(0)
  private readonly serverTotalCount = signal(0)
  private readonly serverActivatedCount = signal(0)
  private readonly serverDiscoveredCount = signal(0)

  // Discovered device shown in the side pane, and the row that opened it so focus can return there.
  public readonly paneDevice = signal<Device | null>(null)
  // Set when the latest-copy fetch for the open pane fails, so the pane can say so.
  public readonly paneLoadError = signal(false)
  private paneTrigger: HTMLElement | null = null
  private paneOverlay?: OverlayRef
  private paneRefresh?: Subscription
  // The list request in flight; a newer one cancels it so an older response cannot overwrite newer rows.
  private devicesRequest?: Subscription
  @ViewChild('paneTemplate') paneTemplate!: TemplateRef<unknown>

  get allCount(): number {
    return this.serverTotalCount()
  }

  // Count for the currently selected tab, used to drive the paginator length.
  get currentTabCount(): number {
    if (this.isCloudMode) {
      return this.serverTotalCount()
    }
    return this.activeTab() === 0 ? this.serverActivatedCount() : this.serverDiscoveredCount()
  }

  get discoveredTabLabel(): string {
    return `${this.translate.instant('devices.tabs.discovered.value')} (${this.discoveredCount})`
  }

  get managedTabLabel(): string {
    return `${this.translate.instant('devices.tabs.managed.value')} (${this.activatedCount})`
  }

  get activatedCount(): number {
    return this.serverActivatedCount()
  }

  get discoveredCount(): number {
    return this.serverDiscoveredCount()
  }

  // Power actions aren't available for devices not managed by Console.
  get isDiscoveredTab(): boolean {
    return !this.isCloudMode && this.activeTab() === 1
  }

  onTabChange(index: number): void {
    this.activeTab.set(index)
    this.paneRefresh?.unsubscribe()
    this.paneDevice.set(null)
    // Different tabs return different result sets, so reset paging to the first page.
    this.resetToFirstPage()
    this.getDevices()
  }

  // The server sorts the whole list, so a new order starts again from the first page.
  sortChanged(sort: Sort): void {
    // Kept so a rebuilt table (after the empty state) shows the same sort arrow.
    this.activeSort.set(sort)
    const field = DevicesComponent.sortFields[sort.active]
    this.pageEvent.orderBy = field && sort.direction ? `${field} ${sort.direction}` : undefined
    this.resetToFirstPage()
    this.getDevices()
  }

  private resetToFirstPage(): void {
    this.pageEvent.startsFrom = 0
    if (this.paginator) {
      this.paginator.pageIndex = 0
    }
  }

  private currentTabStatus(): DeviceFilterStatus | undefined {
    if (this.isCloudMode) {
      return undefined
    }
    return this.activeTab() === 0 ? 'activated' : 'discovered'
  }

  private loadStats(): void {
    this.devicesService.getStats().subscribe({
      next: (stats) => {
        this.serverTotalCount.set(stats.totalCount)
        this.serverActivatedCount.set(stats.activatedCount)
        this.serverDiscoveredCount.set(stats.discoveredCount)
        this.totalCount.set(this.currentTabCount)
      },
      error: (err) => {
        console.error('Error loading device stats:', err)
      }
    })
  }

  get deleteDeviceLabel(): string {
    return this.isCloudMode
      ? this.translate.instant('devices.actions.deactivateCloud.value')
      : this.translate.instant('devices.actions.remove.value')
  }

  // controlMode is only meaningful for activated devices, so it's hidden on the Discovered tab.
  get displayedColumns(): string[] {
    const columns = this.isCloudMode ? [
          'select',
          'hostname',
          'guid',
          'status',
          'productType'
        ] : [
          'select',
          'hostname',
          'productType',
          'connectionType'
        ]
    if (!this.isCloudMode && !this.isDiscoveredTab) {
      columns.push('controlMode')
    }
    columns.push('tags', 'actions')
    return columns
  }

  // Number of icon buttons a row's actions cell renders, which sizes that column.
  get actionCount(): number {
    // A discovered row has Adopt and Delete; Discovered is console-only.
    if (this.isDiscoveredTab) return 2
    return 3 + (this.isCloudMode ? 1 : 2)
  }

  public pageEvent: PageEventOptions = {
    pageSize: 25,
    startsFrom: 0,
    count: 'true'
  }

  // Sortable column ids mapped to the $orderby field the server sorts on.
  private static readonly sortFields: Record<string, string> = {
    hostname: 'hostname',
    guid: 'guid',
    status: 'connectionStatus'
  }

  public activeSort = signal<Sort>({ active: '', direction: '' })

  @ViewChild(MatPaginator) paginator!: MatPaginator

  constructor() {
    this.selectedDevices = new SelectionModel<Device>(true, [])
    this.powerStates = this.devicesService.PowerStates
    this.directionality.change.pipe(takeUntilDestroyed()).subscribe((dir) => this.paneOverlay?.setDirection(dir))
    // Wait for typing to pause before searching later pages, so each keystroke isn't a request.
    this.searchChanged.pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed()).subscribe(() => {
      if (this.searchPageReloadPending) {
        this.getDevices()
      } else {
        this.fillPageWithMatches()
      }
    })
  }

  ngOnInit(): void {
    this.getTagsThenDevices()
  }

  ngAfterViewInit(): void {
    this.devices.filterPredicate = (device, needle) => this.matchesSearch(device, needle)
    // The overlay stays attached; the template's @if decides whether the pane is showing,
    // which lets its leave animation run before it is removed.
    this.paneOverlay = this.overlay.create({
      positionStrategy: this.overlay.position().global(),
      direction: this.directionality.value
    })
    this.paneOverlay.attach(new TemplatePortal(this.paneTemplate, this.viewContainerRef))
  }

  ngOnDestroy(): void {
    this.devicesRequest?.unsubscribe()
    this.paneRefresh?.unsubscribe()
    this.fillRequest?.unsubscribe()
    this.paneOverlay?.dispose()
  }

  applyFilter(event: Event): void {
    this.stopFilling()
    const term = (event.target as HTMLInputElement).value
    if (normalizeSearchTerm(term) !== this.devices.filter && this.pageEvent.startsFrom > 0) {
      this.pageEvent.startsFrom = 0
      if (this.paginator) this.paginator.pageIndex = 0
      this.searchPageReloadPending = true
    }
    this.setSearch(term)
    this.searchChanged.next()
  }

  // searchTerm is the source of truth; the table's filter is its normalized copy.
  setSearch(term: string): void {
    this.searchTerm.set(term.trim())
    this.devices.filter = normalizeSearchTerm(term)
  }
  editDevice(device: Device): void {
    if (!environment.cloud) {
      const sub = this.dialog.open(AddDeviceEnterpriseComponent, {
        height: '650px',
        width: '700px',
        data: device
      })
      sub.afterClosed().subscribe((result) => {
        if (result?.submitted) {
          window.location.reload()
          this.snackBar.open('Device updated successfully', undefined, SnackbarDefaults.defaultSuccess)
        }
      })
    }
  }

  // in order to maintain tag filtering when editing tags,
  // the tags need to be retrieved first,
  // then the filter selection (re) established
  // so the device query reflects the tag filter correctly
  getTagsThenDevices(): void {
    this.devicesService
      .getTags()
      .pipe(
        catchError((err) => {
          const msg: string = this.translate.instant('devices.errorLoadTags.value')

          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          return throwError(err)
        }),
        finalize(() => {
          this.getDevices()
        })
      )
      .subscribe((tags) => {
        this.tags.set(tags)
        this.filteredTags.set(this.filteredTags().filter((t) => tags.includes(t)))
      })
  }

  getDevices(): void {
    // Cancel first: its finalize clears isLoading, which the new request sets again below.
    this.devicesRequest?.unsubscribe()
    this.searchPageReloadPending = false
    this.isLoading.set(true)
    // Later-page matches belong to the page being replaced.
    this.stopFilling()
    let responseTotalCount: number | undefined

    if (!this.isCloudMode) {
      // Console exposes server-side counts for the discovered/managed tabs.
      this.loadStats()
    }

    // Store previous selection before making the request
    const prevSelected = this.selectedDevices.selected.map((d) => d.guid)

    this.devicesRequest = this.devicesService
      .getDevices({ ...this.pageEvent, ...this.serverFilters() })
      .pipe(
        switchMap((res) => {
          responseTotalCount = res.totalCount
          return this.enrichPowerStates(res.data)
        }),
        catchError((err) => {
          console.error('Error in getDevices:', err)
          const msg: string = this.translate.instant('devices.errorLoadDevices.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          // Return an empty array on error
          return of([])
        }),
        finalize(() => {
          this.isLoading.set(false)
        })
      )
      .subscribe((devices) => {
        this.pageDevices.set(devices)
        this.powerStateByGuid.set(byGuid(devices, powerState))
        this.tagsByGuid.set(byGuid(devices, (d) => d.tags))
        this.showLaterMatches([])
        this.statusMessageByGuid.set({})
        // Keep the pane on the refreshed copy of its device, or close it if the device left this page.
        const openGuid = this.paneDevice()?.guid
        if (openGuid) {
          const fresh = devices.find((d) => d.guid === openGuid) ?? null
          this.paneDevice.set(fresh)
          // The list now holds a fresh copy, so an earlier failed detail fetch no longer applies.
          this.paneRefresh?.unsubscribe()
          this.paneLoadError.set(false)
        }
        if (this.isCloudMode) {
          // Cloud has no discovered/managed split, so the paginated response's
          // totalCount is authoritative for the paginator length.
          this.serverTotalCount.set(responseTotalCount ?? devices.length)
          this.totalCount.set(this.serverTotalCount())
        }

        // Restore selection state on data retrieval
        this.selectedDevices.clear()
        const stillSelected = devices.filter((d) => prevSelected.includes(d.guid))
        this.selectedDevices.select(...stillSelected)
        this.fillPageWithMatches()
      })
  }

  private enrichPowerStates(devices: Device[]): Observable<Device[]> {
    if (!this.isCloudMode || !devices.some((device) => device.connectionStatus)) return of(devices)
    return forkJoin(
      devices.map((device) => {
        if (!device.connectionStatus) return of(device)
        return this.devicesService.getPowerState(device.guid).pipe(
          map((result) => ({ ...device, powerstate: result.powerstate })),
          defaultIfEmpty(device),
          catchError((error) => {
            console.error(`Failed to get power state for device ${device.guid}:`, error)
            return of(device)
          })
        )
      })
    )
  }

  /**
   * The search box filters the loaded page, so a search can leave the page mostly empty.
   * Fetch the pages after it, in batches, adding their matches until the page is full or
   * there are no more devices. Matches that are already enough, or no search, undo it.
   */
  fillPageWithMatches(): void {
    this.stopFilling()
    const page = this.pageDevices()
    const needle = this.devices.filter
    const pageSize = this.pageEvent.pageSize
    const filteredOffset = needle ? this.pageEvent.startsFrom : 0
    const laterFilteredPage = filteredOffset > 0
    const needed = needle
      ? pageSize - (laterFilteredPage ? 0 : page.filter((d) => this.matchesSearch(d, needle)).length)
      : 0
    if (needed <= 0) {
      this.showLaterMatches([])
      return
    }
    const onPage = new Set(laterFilteredPage ? [] : page.map((d) => d.guid))
    const found: Device[] = []
    let matchesSeen = 0
    // -1 so the first batch always replaces the previous search's later matches.
    let shownCount = -1
    const batchSize = Math.max(pageSize, FILL_BATCH_SIZE)
    const fetchBatch = (skip: number): Observable<{ skip: number; size: number; newMatches: Device[] }> =>
      this.devicesService
        .getDevices({ pageSize: batchSize, startsFrom: skip, count: 'true', ...this.serverFilters() })
        .pipe(
          map((res) => {
            const rows = res.data
            const firstMatch = found.length
            for (const device of rows) {
              if (found.length < needed && !onPage.has(device.guid) && this.matchesSearch(device, needle)) {
                onPage.add(device.guid)
                if (laterFilteredPage && matchesSeen++ < filteredOffset) continue
                found.push(device)
              }
            }
            return { skip, size: rows.length, firstMatch }
          }),
          switchMap(({ skip, size, firstMatch }) =>
            this.enrichPowerStates(found.slice(firstMatch)).pipe(
              map((matches) => {
                found.splice(firstMatch, matches.length, ...matches)
                return { skip, size, newMatches: matches }
              })
            )
          )
        )

    this.isSearchingMore.set(true)
    this.fillRequest = fetchBatch(laterFilteredPage ? 0 : this.pageEvent.startsFrom + pageSize)
      .pipe(
        // A short batch is the last one; stop there, or as soon as the page is full.
        expand(({ skip, size }) => (size < batchSize || found.length >= needed ? EMPTY : fetchBatch(skip + batchSize))),
        // Matches found so far stay shown if a later batch fails.
        catchError((err) => {
          console.error('Searching later pages failed:', err)
          return EMPTY
        }),
        finalize(() => this.isSearchingMore.set(false))
      )
      .subscribe(({ newMatches }) => {
        // Batches that found nothing new leave the table alone.
        if (found.length === shownCount) return
        shownCount = found.length
        this.showLaterMatches([...found], newMatches)
      })
  }

  /**
   * The search matches what the device reported (every deviceInfo value) and the labels the
   * table shows for it in visible columns, such as product type (non-vPro) and control mode (ACM),
   * which are worked out from the record rather than stored in it.
   */
  matchesSearch(device: Device, needle: string): boolean {
    return (
      deviceMatchesFilter(device, needle) ||
      this.displayedColumns.some((column) => this.columnLabels[column]?.(device).toLowerCase().includes(needle))
    )
  }

  // Unsubscribing runs the search's finalize, which clears isSearchingMore.
  private stopFilling(): void {
    this.fillRequest?.unsubscribe()
  }

  // The server-side filters of the current view, shared by page loads and the later-page search.
  private serverFilters(): Pick<PageEventOptions, 'tags' | 'status' | 'orderBy'> {
    return {
      tags: this.filteredTags(),
      status: this.currentTabStatus(),
      ...(this.pageEvent.orderBy ? { orderBy: this.pageEvent.orderBy } : {})
    }
  }

  // The single writer of the table's rows: the loaded page, then any matches from later pages.
  private showLaterMatches(matches: Device[], newMatches: Device[] = []): void {
    const rows = this.devices.filter && this.pageEvent.startsFrom > 0 ? matches : [...this.pageDevices(), ...matches]
    const selectedGuids = new Set(this.selectedDevices.selected.map((device) => device.guid))
    this.laterMatches.set(matches)
    this.devices.data = rows
    this.selectedDevices.clear()
    this.selectedDevices.select(...rows.filter((device) => selectedGuids.has(device.guid)))
    // Merged rather than replaced: tag edits and power actions update these maps after load.
    this.tagsByGuid.update((tags) => ({ ...tags, ...byGuid(matches, (d) => d.tags) }))
    this.powerStateByGuid.update((states) => ({ ...states, ...byGuid(newMatches, powerState) }))
  }

  tagFilterChange(event: MatSelectChange): void {
    this.filteredTags.set(event.value)
    this.getDevices()
  }

  bulkEditTags(): void {
    let originalTags: string[] = this.selectedDevices.selected[0].tags.slice()
    this.selectedDevices.selected.forEach((device) => {
      originalTags = originalTags.filter((t) => device.tags.includes(t))
    })
    const editedTags: string[] = originalTags.slice()
    editedTags.sort(caseInsensitiveCompare)

    const dialogRef = this.dialog.open(DeviceEditTagsComponent, { data: editedTags })
    dialogRef.afterClosed().subscribe((tagsChanged) => {
      if (tagsChanged) {
        // figure out which tags were added and/or removed
        const addedTags = editedTags.filter((t) => !originalTags.includes(t))
        const removedTags = originalTags.filter((t) => !editedTags.includes(t))

        const requests: Observable<any>[] = []
        this.isLoading.set(true)
        this.selectedDevices.selected.forEach((device) => {
          const tags = device.tags.filter((t) => !removedTags.includes(t))
          tags.push(...addedTags.filter((t) => !tags.includes(t)))
          this.setTags(device, tags.sort(caseInsensitiveCompare))
          const req = this.devicesService.updateDevice(device).pipe(catchError((err) => of({ err })))
          requests.push(req)
        })

        forkJoin(requests).subscribe((result) => {
          this.isLoading.set(false)
          result.forEach((res) => {
            this.setStatusMessage(res.guid, res.StatusMessage)
          })
          this.resetResponse()
          this.getTagsThenDevices()
        })
      }
    })
  }

  editTagsForDevice(deviceId: string): void {
    const device = this.devices.data.find((d) => d.guid === deviceId)
    if (!device) return // device not found
    const editedTags = device.tags == null ? [] : [...device.tags]
    const dialogRef = this.dialog.open(DeviceEditTagsComponent, { data: editedTags })
    dialogRef.afterClosed().subscribe((tagsChanged) => {
      if (tagsChanged) {
        this.setTags(device, editedTags.sort(caseInsensitiveCompare))
        this.devicesService.updateDevice(device).subscribe(() => {
          this.getTagsThenDevices()
        })
      }
    })
  }

  areOnlySomeDevicesSelected(): boolean {
    return !this.isAllSelected() && this.selectedDevices.selected.length > 0
  }

  isAllSelected(): boolean {
    return this.selectedDevices.selected.length === this.devices.data.length
  }

  /** Selects all rows if they are not all selected; otherwise clear selection. */
  masterToggle(): void {
    if (this.isAllSelected()) {
      this.selectedDevices.clear()
    } else {
      this.devices.data.forEach((device) => this.selectedDevices.select(device))
    }
  }

  isNoData(): boolean {
    return !this.isLoading() && this.devices.data.length === 0
  }

  async navigateTo(path: string): Promise<void> {
    await this.router.navigate([`/devices/${path}`])
  }

  trackDevice(_index: number, device: Device): string {
    return device.guid
  }

  // A discovered device has no credentials in console, so the device page can't connect to it.
  // Show what it reported during discovery instead.
  async openDevice(device: Device, event?: Event): Promise<void> {
    // Enter pressed on a button inside the row belongs to that button, not the row.
    if (event instanceof KeyboardEvent && event.target !== event.currentTarget) return
    if (this.isDiscoveredTab) {
      this.paneTrigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null
      this.paneDevice.set(device)
      this.paneLoadError.set(false)
      this.refreshPaneDevice(device.guid)
      return
    }
    if (device.deviceInfo?.guidUnresolved) {
      this.resolveThenOpen(device)
      return
    }
    await this.navigateTo(device.guid)
  }

  // The device was added while Console could not reach it, so its GUID is a placeholder.
  // Ask Console to read the real AMT UUID before opening the device page.
  private resolveThenOpen(device: Device): void {
    this.isLoading.set(true)
    this.devicesService
      .resolveDeviceGUID(device.guid)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (resolved) => {
          if (resolved.guid !== device.guid) {
            this.snackBar.open(
              this.translate.instant('devices.unresolved.resolved.value'),
              undefined,
              SnackbarDefaults.defaultSuccess
            )
          }
          void this.navigateTo(resolved.guid)
        },
        error: (err) => {
          // 409: the AMT UUID already has its own record, so this entry is a duplicate.
          if (err?.status === 409) {
            this.offerToDeleteDuplicate(device, err?.error?.message)
            return
          }
          // 400: Console still could not read the AMT UUID. Say why and stay on the list: the
          // device page could not reach the device either, and its own notice would hide the reason.
          if (err?.status === 400 && err?.error?.message) {
            this.snackBar.open(err.error.message, undefined, SnackbarDefaults.longError)
            return
          }
          void this.navigateTo(device.guid)
        }
      })
  }

  // Console's 409 names the AMT UUID of the record the device already has. Name both
  // records in the question, so the user can see which entry goes and which one stays.
  private offerToDeleteDuplicate(device: Device, reason?: string): void {
    const existingGuid = reason?.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)?.[0].toLowerCase()
    const existing = this.devices.data.find((d) => d.guid?.toLowerCase() === existingGuid)
    const data = existingGuid
      ? {
          message: 'devices.unresolved.duplicateOf',
          params: {
            duplicate: this.describeRecord(device),
            existing: existing ? this.describeRecord(existing) : existingGuid
          }
        }
      : { message: 'devices.unresolved.duplicate' }
    this.dialog
      .open(AreYouSureDialogComponent, { data })
      .afterClosed()
      .subscribe((result) => {
        if (result !== true) return
        this.devicesService.sendDeactivate(device.guid).subscribe({
          next: () => this.getDevices(),
          error: (err) => console.error(err)
        })
      })
  }

  // A record as the user knows it from the list: its name, with the address when it has both.
  private describeRecord(device: Device): string {
    const name = device.friendlyName || device.hostname || device.guid
    return device.hostname && device.hostname !== name ? `${name} (${device.hostname})` : name
  }

  // rpc-go may have synced since the list was loaded, so fetch the latest copy while the
  // cached row is shown. A failed fetch leaves the cached copy in place and flags the error.
  private refreshPaneDevice(guid: string): void {
    this.paneRefresh?.unsubscribe()
    this.paneRefresh = this.devicesService
      .getDevice(guid)
      .pipe(
        catchError(() => of(null)),
        // The error interceptor completes a 504 without emitting.
        defaultIfEmpty(null)
      )
      .subscribe((latest) => {
        if (this.paneDevice()?.guid !== guid) return
        if (latest) {
          this.paneDevice.set(latest)
        } else {
          this.paneLoadError.set(true)
        }
      })
  }

  closePane(): void {
    this.paneRefresh?.unsubscribe()
    this.paneDevice.set(null)
    this.paneLoadError.set(false)
    this.paneTrigger?.focus()
    this.paneTrigger = null
  }

  protected readonly adoptEligibility = adoptEligibility

  // Adopting opens the edit device dialog. Saving the device's AMT credentials there
  // (PATCH /api/v1/devices with a password) moves it to Managed in Console.
  adoptDevice(device: Device): void {
    if (!adoptEligibility(device).eligible) return
    this.dialog
      .open(AddDeviceEnterpriseComponent, { height: '650px', width: '700px', data: device })
      .afterClosed()
      .subscribe((result) => {
        if (result?.submitted) this.onManaged()
      })
  }

  private onManaged(): void {
    this.snackBar.open(
      this.translate.instant('devices.adopt.success.value'),
      undefined,
      SnackbarDefaults.defaultSuccess
    )
    // The tab group is bound to activeTab and emits selectedTabChange, so onTabChange closes the pane
    // and reloads the lists and counts. Calling it here as well would load them twice.
    this.activeTab.set(0)
  }

  // Prefers the productType stored on the device record; falls back to the
  // firmware SKU bits reported by the device.
  getProductType(device: Device): string {
    return productTypeOf(device)
  }

  getConnectionType(device: Device): string {
    return connectionTypeOf(device)
  }

  // Only a CIRA device holds a standing connection to Console, so only it has a
  // connected or disconnected state to show. A Direct device has none.
  getConnectionState(device: Device): 'connected' | 'disconnected' | '' {
    if (connectionTypeOf(device) !== 'CIRA') return ''
    return device.connectionStatus === true ? 'connected' : 'disconnected'
  }

  readonly getControlMode = deviceControlMode
  protected readonly controlModeKey = controlModeKey

  // The one label for a connection state, shared by the cloud Status and Console Connection columns.
  translateConnectionStatus(status?: boolean): string {
    switch (status) {
      case false:
        return this.translate.instant('common.disconnected.value')
      case true:
        return this.translate.instant('common.connected.value')
      default:
        return this.translate.instant('common.unknown.value')
    }
  }

  bulkPowerAction(action: number): void {
    const requests: Observable<any>[] = []
    this.isLoading.set(true)
    this.selectedDevices.selected.forEach((z) => {
      requests.push(
        this.devicesService.sendPowerAction(z.guid, action).pipe(
          catchError((err) => of({ err })),
          map((i) => ({
            StatusMessage: i?.Body?.ReturnValueStr ? i.Body.ReturnValueStr : 'ERROR',
            StatusType: i?.Body && i.Body.ReturnValue !== undefined ? i.Body.ReturnValue : -1,
            guid: z.guid
          }))
        )
      )
    })

    forkJoin(requests).subscribe((result) => {
      this.isLoading.set(false)
      result.forEach((res) => {
        this.setStatusMessage(res.guid, res.StatusMessage)
      })
      this.resetResponse()
    })
  }

  sendPowerAction(deviceId: string, action: number): void {
    this.isLoading.set(true)
    this.devicesService
      .sendPowerAction(deviceId, action)
      .pipe(
        catchError((): any => {
          this.setStatusMessage(deviceId, 'ERROR')
        }),
        finalize(() => {
          this.isLoading.set(false)
        })
      )
      .subscribe({
        next: (data) => {
          this.setStatusMessage(deviceId, data.Body.ReturnValueStr)
          this.resetResponse()
          this.devicesService
            .getPowerState(deviceId)
            .pipe(delay(2000))
            .subscribe((z) => {
              this.powerStateByGuid.update((states) => ({ ...states, [deviceId]: z.powerstate }))
            })
        },
        error: (err) => {
          console.error(err)
        }
      })
  }

  sendDeactivate(deviceId: string): void {
    const dialogRef = this.dialog.open(AreYouSureDialogComponent)
    dialogRef.afterClosed().subscribe((result) => {
      if (result === true) {
        this.isLoading.set(true)
        this.devicesService
          .sendDeactivate(deviceId)
          .pipe(
            finalize(() => {
              this.isLoading.set(false)
            })
          )
          .subscribe({
            next: (data) => {
              this.setStatusMessage(deviceId, data?.status ?? '')
              if (environment.cloud) {
                setTimeout(() => {
                  this.getTagsThenDevices()
                }, 3000)
              } else {
                this.getDevices()
              }
            },
            error: (err) => {
              this.setStatusMessage(deviceId, 'ERROR')
              console.error(err)
            }
          })
      }
    })
  }

  bulkDeactivate(): void {
    const dialogRef = this.dialog.open(AreYouSureDialogComponent)
    dialogRef.afterClosed().subscribe((result) => {
      if (result === true) {
        this.isLoading.set(true)
        from(this.selectedDevices.selected)
          .pipe(
            concatMap((device) =>
              this.devicesService.sendDeactivate(device.guid).pipe(
                catchError((err) => of({ err })),
                this.isCloudMode
                  ? map((i) => ({
                      StatusMessage: i?.status ? i.status : 'ERROR',
                      guid: device.guid
                    }))
                  : map((res) => res),
                this.isCloudMode ? map((res) => res) : delay(500) // Delay after each request if not in cloud mode
              )
            )
          )
          .subscribe({
            next: (res) => {
              if (this.isCloudMode) {
                this.setStatusMessage(res.guid, res.StatusMessage)
              }
            },
            error: () => {
              const msg: string = this.translate.instant('devices.errorDeactivateDevice.value')

              this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
            },
            complete: () => {
              this.isLoading.set(false)
              setTimeout(() => {
                this.getTagsThenDevices()
              }, 1500)
            }
          })
      }
    })
  }

  private setStatusMessage(guid: string, message: string): void {
    this.statusMessageByGuid.update((messages) => ({ ...messages, [guid]: message }))
  }

  // The row object is what gets saved; the signal is what the tags cell renders.
  private setTags(device: Device, tags: string[]): void {
    device.tags = tags
    this.tagsByGuid.update((all) => ({ ...all, [device.guid]: tags }))
  }

  resetResponse(): void {
    setTimeout(() => {
      this.statusMessageByGuid.update((messages) =>
        Object.fromEntries(
          Object.entries(messages).map(([guid, message]) => [guid, message === 'SUCCESS' ? '' : message])
        )
      )
    }, 5000)
  }

  addDevice(): void {
    if (!environment.cloud) {
      const sub = this.dialog.open(AddDeviceEnterpriseComponent, {
        height: '650px',
        width: '700px'
      })
      sub.afterClosed().subscribe((result) => {
        if (result?.submitted) {
          this.getDevices()
        }
      })
    } else {
      this.dialog.open(AddDeviceComponent, {
        height: '500px',
        width: '600px'
      })
    }
  }

  pageChanged(event: PageEvent): void {
    this.pageEvent.pageSize = event.pageSize
    this.pageEvent.startsFrom = event.pageIndex * event.pageSize
    this.getTagsThenDevices()
  }
}

function powerState(device: Device): number {
  return (device as Device & PowerState).powerstate
}

function byGuid<T>(devices: Device[], value: (device: Device) => T): Record<string, T> {
  return Object.fromEntries(devices.map((d) => [d.guid, value(d)]))
}

// How long typing must pause before later pages are searched.
const SEARCH_DEBOUNCE_MS = 300
// Later pages are fetched this many devices at a time (or a page, if larger) to keep requests few.
const FILL_BATCH_SIZE = 100

// Long lists (e.g. a common digit in every cert hash) are cut, so the tooltip stays readable.
const MAX_TOOLTIP_MATCHES = 8

function searchMatchTooltip(matches: SearchMatch[], translate: TranslateService): string {
  const lines = matches.slice(0, MAX_TOOLTIP_MATCHES).map((match) => {
    const field = match.key
      .split('.')
      .pop()!
      .replace(/\[\d+\]/g, '')
    const aliases: Record<string, string> = {
      lmsVersion: 'lms',
      lmsInstalled: 'lms',
      osName: 'os',
      osDistro: 'os',
      fwSku: 'sku',
      osIpAddress: 'ipAddress',
      dnsSuffixOS: 'dnsSuffix',
      wired: 'wiredAdapters',
      wireless: 'wirelessAdapters',
      csmeId: 'upidCsmeId',
      oemId: 'upidOemId',
      oemPlatformIdType: 'upidOemPlatformIdType'
    }
    const labelKey = `devices.discoveredPane.${aliases[field] ?? field}.value`
    const translated = translate.instant(labelKey)
    const fallback = field === 'guid' ? 'GUID' : field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ')
    const label = translated === labelKey ? fallback.charAt(0).toUpperCase() + fallback.slice(1) : translated
    return `${label}: ${match.value}`
  })
  if (matches.length > MAX_TOOLTIP_MATCHES) lines.push(`+${matches.length - MAX_TOOLTIP_MATCHES}`)
  return lines.join('; ')
}
