/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

// Tests the deletion of a device created in create.spec.ts
import { httpCodes } from '../../fixtures/api/httpCodes'
import { empty } from '../../fixtures/api/general'
import { tags } from '../../fixtures/api/tags'

const describeWhenNotCloud = Cypress.expose('CLOUD') ? describe.skip : describe

// Detect auto-add device mode via the same flag used by the RPC helpers
const autoAddDevice = Cypress.expose('AUTO_ADD_DEVICE') === true || Cypress.expose('AUTO_ADD_DEVICE') === 'true'

// When auto-add device is enabled, device is automatically removed during deactivation,
// so skip the manual deletion tests
const describeWhenNoAutoDelete = autoAddDevice ? describe.skip : describeWhenNotCloud

const TEST_DEVICE_NAME = 'Test Device'

// Activation can register the same address as a second device, so match the
// row of create.spec.ts by the exact "hostname (friendly name)" text of its
// hostname cell. A substring match would also select names such as "Test Device Backup".
const normalizeText = (text: string): string => text.replace(/\s+/g, ' ').trim()

// The cell can also hold the "Unverified" marker (device added anyway) and the search-match icon.
const hostnameText = (row: HTMLElement): string => {
  const cell = Cypress.$(row).find('mat-cell.mat-column-hostname').clone()
  cell.find('[data-cy="unresolvedGuid"], [data-cy="searchMatchIcon"]').remove()
  return normalizeText(cell.text())
}

const testDeviceRows = (): Cypress.Chainable<JQuery<HTMLElement>> =>
  cy.get('mat-row').filter((_, row) => hostnameText(row) === `${Cypress.expose('DEVICE')} (${TEST_DEVICE_NAME})`)

// ---------------------------- Test section ----------------------------

describeWhenNoAutoDelete('Test Device Deletion', () => {
  beforeEach('Setup and login', () => {
    cy.setup()
  })

  beforeEach('Setup intercepts for UI Testing', () => {
    // Stub the get tags request
    cy.myIntercept('GET', /tags$/, {
      statusCode: httpCodes.SUCCESS,
      body: tags.getAll.success.response
    }).as('get-tags')

    // Stub the get devices request returning the device created in create.spec.ts
    cy.myIntercept('GET', /devices\?\$top=25&\$skip=0&\$count=true/, {
      statusCode: httpCodes.SUCCESS,
      body: {
        data: [
          {
            hostname: Cypress.expose('DEVICE'),
            friendlyName: 'Test Device',
            username: 'admin',
            guid: '123e4567-e89b-12d3-a456-426614174000',
            connectionStatus: 1,
            tags: [],
            useTLS: true,
            allowSelfSigned: true,
            // create.spec.ts adds the device anyway before activation, so the list marks it Unverified
            deviceInfo: { guidUnresolved: true }
          }
        ],
        totalCount: 1
      }
    }).as('get-devices')

    // Stub the delete device request
    cy.myIntercept('DELETE', /.*devices.*/, {
      statusCode: httpCodes.NO_CONTENT,
      body: {}
    }).as('delete-device')
  })

  it('should not delete device when cancelled', () => {
    cy.goToPage('Devices')
    cy.wait('@get-devices')
    cy.wait('@get-tags')

    // Verify the device is present
    cy.get('mat-cell').contains(Cypress.expose('DEVICE'))
    cy.get('mat-cell').contains('Test Device')

    // Click delete but cancel
    cy.get('mat-cell').contains('delete').click()
    cy.get('button').contains('No').click()

    // Verify the device still exists
    cy.get('mat-cell').contains(Cypress.expose('DEVICE'))
    cy.get('mat-cell').contains('Test Device')
  })

  it('should delete the device created in create.spec.ts', () => {
    cy.goToPage('Devices')
    cy.wait('@get-devices').then(({ response }) => {
      const devices = response?.body.data as { hostname: string; friendlyName: string; guid: string }[]
      expect(devices, 'initial device list').to.be.an('array')
      const matchingDevices = devices.filter(
        (device) => device.hostname === Cypress.expose('DEVICE') && device.friendlyName === TEST_DEVICE_NAME
      )
      expect(matchingDevices, 'matching device').to.have.length(1)
      expect(matchingDevices[0].guid, 'device GUID').to.be.a('string').and.have.length.greaterThan(0)
      cy.wrap(matchingDevices[0].guid).as('device-guid')
    })
    cy.wait('@get-tags')

    // Verify the device is present before deletion
    cy.get('mat-cell').contains(Cypress.expose('DEVICE'))
    cy.get('mat-cell').contains('Test Device')

    // Change API response to return empty list after deletion
    cy.myIntercept('GET', /devices\?\$top=25&\$skip=0&\$count=true/, {
      statusCode: httpCodes.SUCCESS,
      body: empty.response
    }).as('get-devices-after-delete')

    // Click delete and confirm
    testDeviceRows().should('have.length', 1).find('mat-cell').contains('delete').click()
    cy.get('button').contains('Yes').click()

    // Wait for delete and list refresh requests
    cy.wait('@delete-device').then((req) => {
      cy.wrap(req).its('response.statusCode').should('eq', httpCodes.NO_CONTENT)
      cy.get<string>('@device-guid').then((deviceGuid) => {
        expect(new URL(req.request.url).pathname.split('/').pop(), 'deleted device GUID').to.eq(deviceGuid)
      })
    })
    cy.wait('@get-devices-after-delete').then(({ response }) => {
      expect(response?.statusCode).to.eq(httpCodes.SUCCESS)
      const devices = response?.body.data as { guid: string }[]
      expect(devices, 'refreshed device list').to.be.an('array')
      cy.get<string>('@device-guid').then((deviceGuid) => {
        expect(
          devices.map((device) => device.guid),
          'refreshed device GUIDs'
        ).not.to.include(deviceGuid)
      })
    })

    // Verify the device no longer appears in the list
    // Count matching rows instead of chaining from cy.get('mat-row'): once the last
    // device is deleted the table has no mat-row at all, and cy.get would fail.
    const deletedDeviceName = `${Cypress.expose('DEVICE')} (${TEST_DEVICE_NAME})`
    cy.get('body').should(($body) => {
      const remaining = $body.find('mat-row').filter((_, row) => hostnameText(row) === deletedDeviceName)
      expect(remaining, 'rows of the deleted device').to.have.length(0)
    })
  })
})
