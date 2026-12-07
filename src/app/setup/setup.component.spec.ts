/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { ComponentFixture, TestBed } from '@angular/core/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { of, throwError } from 'rxjs'
import { provideTranslateService } from '@ngx-translate/core'
import { createSpyObj, type SpyObj } from '../../test-helpers'
import { AuthService } from '../auth.service'
import { SetupComponent } from './setup.component'

describe('SetupComponent', () => {
  let fixture: ComponentFixture<SetupComponent>
  let component: SetupComponent
  let authService: SpyObj<AuthService>
  let replaceLocation: ReturnType<typeof vi.spyOn>
  let originalSignInUrl: string | undefined

  beforeEach(() => {
    window.history.replaceState(null, document.title, '/setup#setup-token')
    const runtimeConfig = window as Window & { __CONSOLE_SIGN_IN_URL__?: string }
    originalSignInUrl = runtimeConfig.__CONSOLE_SIGN_IN_URL__
    runtimeConfig.__CONSOLE_SIGN_IN_URL__ = 'https://console.example.test:8181/'
    replaceLocation = vi.spyOn(window.location, 'replace').mockImplementation(() => undefined)
    authService = createSpyObj('AuthService', [
      'getSetupStatus',
      'completeFirstRunSetup'
    ])
    authService.getSetupStatus.mockReturnValue(of({ setupRequired: true }))
    TestBed.configureTestingModule({
      imports: [SetupComponent],
      providers: [provideTranslateService(), { provide: AuthService, useValue: authService }]
    })

    fixture = TestBed.createComponent(SetupComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  afterEach(() => {
    const runtimeConfig = window as Window & { __CONSOLE_SIGN_IN_URL__?: string }
    runtimeConfig.__CONSOLE_SIGN_IN_URL__ = originalSignInUrl
    replaceLocation.mockRestore()
  })

  it('clears the fragment immediately and submits the token only in the setup request body', () => {
    authService.completeFirstRunSetup.mockReturnValue(of({ status: 'configured' }))
    expect(component.setupTokenFromFragment()).toBe(true)
    expect(component.form.controls.setupToken.value).toBe('setup-token')
    component.form.patchValue({
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })

    expect(window.location.hash).toBe('')
    component.submit()

    expect(authService.completeFirstRunSetup).toHaveBeenCalledWith(
      'setup-token',
      'admin',
      'Strong-password-123!',
      'Strong-password-123!'
    )
    expect(replaceLocation).toHaveBeenCalledWith('https://console.example.test:8181/login')
  })

  it('asks for the setup token when the URL has no fragment and submits the typed token', () => {
    window.history.replaceState(null, document.title, '/setup')
    authService.completeFirstRunSetup.mockReturnValue(of({ status: 'configured' }))
    const withoutToken = TestBed.createComponent(SetupComponent)
    withoutToken.detectChanges()
    const page = withoutToken.componentInstance

    expect(page.setupTokenFromFragment()).toBe(false)
    expect(withoutToken.nativeElement.querySelector('input[formControlName="setupToken"]')).not.toBeNull()

    page.form.patchValue({
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })
    page.submit()
    expect(authService.completeFirstRunSetup).not.toHaveBeenCalled()
    expect(page.form.controls.setupToken.hasError('required')).toBe(true)

    page.form.controls.setupToken.setValue('typed-token')
    page.submit()

    expect(authService.completeFirstRunSetup).toHaveBeenCalledWith(
      'typed-token',
      'admin',
      'Strong-password-123!',
      'Strong-password-123!'
    )
  })

  it('does not submit invalid, weak, or mismatched credentials', () => {
    component.form.setValue({
      setupToken: 'setup-token',
      username: 'admin',
      password: 'aaaaaaaa',
      confirmPassword: 'different'
    })

    component.submit()

    expect(authService.completeFirstRunSetup).not.toHaveBeenCalled()
    expect(component.form.controls.password.hasError('weakPassword')).toBe(true)
  })

  it('clears setup state when the server reports setup already completed', () => {
    authService.completeFirstRunSetup.mockReturnValue(
      throwError(() => ({ status: 409, error: { code: 'SETUP_ALREADY_COMPLETED' } }))
    )
    component.form.setValue({
      setupToken: 'setup-token',
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })

    component.submit()

    expect(component.setupRequired()).toBe(false)
    expect(component.statusMessage()).toBe('setup.alreadyComplete.value')
    expect(replaceLocation).not.toHaveBeenCalled()
  })

  it('asks for the terminal token when the setup token is not valid', () => {
    authService.completeFirstRunSetup.mockReturnValue(
      throwError(() => ({ status: 401, error: { code: 'INVALID_SETUP_TOKEN' } }))
    )
    component.form.setValue({
      setupToken: 'expired-token',
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })

    component.submit()

    expect(component.statusIsError()).toBe(true)
    expect(component.statusMessage()).toBe('setup.tokenInvalid.value')
  })

  it('tells the user to restart Console when the setup token has expired', () => {
    component.setupTokenFromFragment.set(true)
    authService.completeFirstRunSetup.mockReturnValue(
      throwError(() => ({ status: 401, error: { code: 'SETUP_TOKEN_EXPIRED' } }))
    )
    component.form.setValue({
      setupToken: 'expired-token',
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })

    component.submit()

    expect(component.statusIsError()).toBe(true)
    expect(component.statusMessage()).toBe('setup.tokenExpired.value')
    expect(component.setupTokenFromFragment()).toBe(true)
  })

  it('shows the token field again when a token from the URL is rejected', () => {
    component.setupTokenFromFragment.set(true)
    authService.completeFirstRunSetup.mockReturnValue(
      throwError(() => ({ status: 401, error: { code: 'INVALID_SETUP_TOKEN' } }))
    )
    component.form.setValue({
      setupToken: 'wrong-token',
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })

    component.submit()

    expect(component.setupTokenFromFragment()).toBe(false)
  })

  it('shows confirmation mismatch feedback and clears it when the password matches', () => {
    component.form.setValue({
      setupToken: 'setup-token',
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Different-password-123!'
    })

    component.submit()
    fixture.detectChanges()

    expect(authService.completeFirstRunSetup).not.toHaveBeenCalled()
    expect(fixture.nativeElement.querySelector('mat-error')?.textContent).toContain('setup.confirmMismatch.value')

    component.form.controls.password.setValue('Different-password-123!')
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('mat-error')).toBeNull()
  })

  describe('credential rules', () => {
    const strongPassword = 'Strong-password-123!'

    function fill(username: string, password: string) {
      component.form.setValue({ setupToken: 'setup-token', username, password, confirmPassword: password })
    }

    it.each([
      'bad name',
      '.admin',
      '-admin',
      '_admin',
      'a'.repeat(65),
      'admín',
      'ad/min'
    ])('rejects the username %j before submitting', (username) => {
      fill(username, strongPassword)

      component.submit()
      fixture.detectChanges()

      expect(authService.completeFirstRunSetup).not.toHaveBeenCalled()
      expect(component.form.controls.username.hasError('pattern')).toBe(true)
      expect(fixture.nativeElement.querySelector('mat-error')?.textContent).toContain('setup.usernameRules.value')
    })

    it.each([
      'admin',
      'a',
      '9lives',
      'a'.repeat(64),
      'user.name_1-x'
    ])('accepts the username %j', (username) => {
      authService.completeFirstRunSetup.mockReturnValue(of({ status: 'configured' }))
      fill(username, strongPassword)

      component.submit()

      expect(component.form.controls.username.valid).toBe(true)
      expect(authService.completeFirstRunSetup).toHaveBeenCalledOnce()
    })

    it('shows the username rules as a hint', () => {
      expect(fixture.nativeElement.textContent).toContain('setup.usernameRules.value')
    })

    it.each([
      ` ${strongPassword}`,
      `${strongPassword} `,
      ` ${strongPassword} `,
      `${strongPassword}\t`
    ])('rejects the password %j with leading or trailing whitespace', (password) => {
      fill('admin', password)

      component.submit()
      fixture.detectChanges()

      expect(authService.completeFirstRunSetup).not.toHaveBeenCalled()
      expect(component.form.controls.password.hasError('passwordWhitespace')).toBe(true)
      expect(component.form.controls.password.hasError('weakPassword')).toBe(false)
      expect(fixture.nativeElement.textContent).toContain('setup.passwordWhitespace.value')
    })

    it('allows spaces inside the password', () => {
      authService.completeFirstRunSetup.mockReturnValue(of({ status: 'configured' }))
      fill('admin', 'Strong password 123!')

      component.submit()

      expect(component.form.controls.password.valid).toBe(true)
      expect(authService.completeFirstRunSetup).toHaveBeenCalledOnce()
    })
  })

  describe('setup token in the URL', () => {
    it('removes the fragment and keeps the router history state', () => {
      window.history.replaceState({ navigationId: 7 }, document.title, '/setup#setup-token')
      const replaceState = vi.spyOn(window.history, 'replaceState')

      TestBed.createComponent(SetupComponent)

      expect(replaceState).toHaveBeenCalledExactlyOnceWith({ navigationId: 7 }, document.title, '/setup')
      expect(window.location.hash).toBe('')
      expect(window.history.state).toEqual({ navigationId: 7 })
    })

    it('leaves the history entry alone when the URL has no fragment', () => {
      window.history.replaceState({ navigationId: 7 }, document.title, '/setup')
      const replaceState = vi.spyOn(window.history, 'replaceState')

      TestBed.createComponent(SetupComponent)

      expect(replaceState).not.toHaveBeenCalled()
      expect(window.history.state).toEqual({ navigationId: 7 })
    })
  })

  it('does not touch local storage after a successful setup', () => {
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    authService.completeFirstRunSetup.mockReturnValue(of({ status: 'configured' }))
    component.form.patchValue({
      username: 'admin',
      password: 'Strong-password-123!',
      confirmPassword: 'Strong-password-123!'
    })

    component.submit()

    expect(removeItem).not.toHaveBeenCalled()
    expect(replaceLocation).toHaveBeenCalledWith('https://console.example.test:8181/login')
  })

  it('shows the unavailable message when the status call fails, such as an empty 200', () => {
    authService.getSetupStatus.mockReturnValue(throwError(() => ({ status: 200, error: null })))
    const failed = TestBed.createComponent(SetupComponent)
    failed.detectChanges()

    expect(failed.componentInstance.statusIsError()).toBe(true)
    expect(failed.componentInstance.statusMessage()).toBe('setup.serviceUnavailable.value')
  })
})
