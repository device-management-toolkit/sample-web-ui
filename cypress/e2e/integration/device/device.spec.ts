/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

// Tests the creation of a profile
import { httpCodes } from '../../fixtures/api/httpCodes'
import { devices } from '../../fixtures/api/device'
import { tags } from '../../fixtures/api/tags'
import { eventLogs } from '../../fixtures/api/eventlog'

// ---------------------------- Test section ----------------------------

describe('Test Device Page', () => {
  beforeEach('', () => {
    cy.setup()

    cy.myIntercept('GET', /tags$/, {
      statusCode: httpCodes.SUCCESS,
      body: tags.getAll.success.response
    }).as('get-tags')

    cy.myIntercept('GET', /devices\?\$top=25&\$skip=0&\$count=true/, {
      statusCode: httpCodes.SUCCESS,
      body: devices.getAll.success.response
    }).as('get-devices')

    cy.myIntercept('GET', /.*power.*/, {
      statusCode: httpCodes.SUCCESS,
      body: { powerState: 2 }
    }).as('get-powerstate')
  })

  it('loads all the devices', () => {
    cy.goToPage('Devices')
    cy.wait('@get-devices').its('response.statusCode').should('eq', 200)
    cy.wait('@get-powerstate').its('response.statusCode').should('eq', 200)
  })

  // UI Only
  it('filters for windows devices', () => {
    if (Cypress.expose('ISOLATE').charAt(0).toLowerCase() !== 'n') {
      cy.myIntercept('GET', /devices\?tags=Windows&\$top=25&\$skip=0&\$count=true/, {
        statusCode: httpCodes.SUCCESS,
        body: devices.getAll.windows.response
      }).as('get-windows')

      cy.goToPage('Devices')
      cy.wait('@get-tags')
      cy.wait('@get-devices')

      // Filter for Windows devices
      cy.get('[data-cy="filterTags"]').click()

      cy.contains('mat-option', 'Windows').click()

      cy.wait('@get-windows').its('response.statusCode').should('eq', 200)

      // Remove Filter for Windows devices
      cy.contains('mat-option', 'Windows').click()
      cy.wait('@get-devices').its('response.statusCode').should('eq', 200)
    }
  })

  it('selects the first device', () => {
    cy.goToPage('Devices')
    cy.wait('@get-devices').its('response.statusCode').should('eq', 200)
    cy.wait('@get-tags').its('response.statusCode').should('eq', 200)

    // Mock what the device page loads, so its requests cannot fail after the click.
    cy.myIntercept('GET', /devices\/(?!stats).+/, {
      statusCode: httpCodes.SUCCESS,
      body: devices.getAll.success.response
    }).as('get-device-by-id')
    cy.myIntercept('GET', /.*features.*/, {
      statusCode: httpCodes.SUCCESS,
      body: eventLogs.amtFeatures.success.response
    }).as('get-features')
    cy.myIntercept('GET', /.*version.*/, {
      statusCode: httpCodes.SUCCESS,
      body: eventLogs.version.success.response
    }).as('get-version')
    cy.myIntercept('GET', /.*general.*/, {
      statusCode: httpCodes.SUCCESS,
      body: eventLogs.general.success.response
    }).as('get-general')
    cy.myIntercept('GET', /.*alarmOccurrences.*/, {
      statusCode: httpCodes.SUCCESS,
      body: eventLogs.alarmOccurrences.success.response
    }).as('get-alarmOccurrences')

    cy.get('mat-table mat-row:first').click()

    cy.url().should('include', '/devices/')
    cy.wait('@get-features').its('response.statusCode').should('eq', 200)
  })
})
