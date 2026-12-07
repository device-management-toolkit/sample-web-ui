/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Component, inject, signal } from '@angular/core'
import { FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms'
import { MatButton } from '@angular/material/button'
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card'
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field'
import { MatInput } from '@angular/material/input'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { environment } from '../../environments/environment'
import { AuthService } from '../auth.service'
import { adminPasswordValidator } from '../shared/admin-password.validator'
import { passwordConfirmationErrorState } from '../shared/password-confirmation-error-state'

// Console's rules for the administrator username (1-64 ASCII letters, digits, '.', '_' or '-',
// starting with a letter or digit) and its setup password (no leading or trailing whitespace).
// The password rule is for setup only: Console's change-password endpoint accepts spaces.
const usernamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const edgeWhitespace = /^\s|\s$/

const passwordWhitespaceValidator: ValidatorFn = (control): ValidationErrors | null =>
  edgeWhitespace.test(String(control.value ?? '')) ? { passwordWhitespace: true } : null

@Component({
  selector: 'app-setup',
  templateUrl: './setup.component.html',
  styleUrls: ['./setup.component.scss'],
  imports: [
    MatButton,
    MatCard,
    MatCardContent,
    MatCardHeader,
    MatCardTitle,
    MatError,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    ReactiveFormsModule,
    TranslatePipe
  ]
})
export class SetupComponent {
  private readonly authService = inject(AuthService)
  private readonly formBuilder = inject(FormBuilder)
  private readonly translate = inject(TranslateService)

  readonly isLoading = signal(false)
  readonly setupRequired = signal(false)
  readonly statusMessage = signal('')
  readonly statusIsError = signal(false)
  readonly setupTokenFromFragment = signal(false)
  readonly form = this.formBuilder.nonNullable.group({
    setupToken: ['', Validators.required],
    username: ['', [Validators.required, Validators.pattern(usernamePattern)]],
    password: ['', [
        Validators.required,
        adminPasswordValidator,
        passwordWhitespaceValidator
      ]],
    confirmPassword: ['', Validators.required]
  })
  readonly confirmationErrorState = passwordConfirmationErrorState(() => this.confirmationMismatch)

  private setupToken = ''

  constructor() {
    this.setupToken = window.location.hash.slice(1)
    this.setupTokenFromFragment.set(Boolean(this.setupToken))
    if (this.setupToken) {
      this.form.controls.setupToken.setValue(this.setupToken)
      // Keep the token out of the URL and history, and keep the router's own history state.
      window.history.replaceState(
        window.history.state,
        document.title,
        `${window.location.pathname}${window.location.search}`
      )
    }

    this.isLoading.set(true)
    this.authService
      .getSetupStatus()
      .subscribe({
        next: (status) => {
          this.setupRequired.set(status.setupRequired)
          if (!status.setupRequired) {
            this.setupToken = ''
            this.statusMessage.set(this.translate.instant('setup.alreadyComplete.value'))
          }
        },
        error: () => {
          this.statusIsError.set(true)
          this.statusMessage.set(this.translate.instant('setup.serviceUnavailable.value'))
        }
      })
      .add(() => this.isLoading.set(false))
  }

  get confirmationMismatch(): boolean {
    const { password, confirmPassword } = this.form.getRawValue()
    return confirmPassword.length > 0 && password !== confirmPassword
  }

  submit(): void {
    this.form.markAllAsTouched()
    if (this.form.invalid || this.confirmationMismatch || !this.setupRequired()) {
      return
    }

    const { setupToken, username, password, confirmPassword } = this.form.getRawValue()
    this.isLoading.set(true)
    this.statusMessage.set('')
    this.authService
      .completeFirstRunSetup(setupToken, username, password, confirmPassword)
      .subscribe({
        next: () => {
          this.setupToken = ''
          const runtimeConfig = window as Window & { __CONSOLE_SIGN_IN_URL__?: string }
          const signInBase = runtimeConfig.__CONSOLE_SIGN_IN_URL__ || environment.mpsServer || window.location.origin
          window.location.replace(new URL('/login', signInBase).href)
        },
        error: (error: { status?: number; error?: { code?: string } }) => {
          const code = error.error?.code
          this.statusIsError.set(true)
          if (error.status === 409 || code === 'SETUP_ALREADY_COMPLETED') {
            this.statusMessage.set(this.translate.instant('setup.alreadyComplete.value'))
            this.setupRequired.set(false)
            this.setupToken = ''
          } else if (code === 'SETUP_TOKEN_EXPIRED') {
            // A restart issues a new token on a new port, so this page cannot be reused.
            this.statusMessage.set(this.translate.instant('setup.tokenExpired.value'))
          } else if (error.status === 401 || code === 'INVALID_SETUP_TOKEN') {
            // The fragment is already cleared, so let the user paste the right token.
            this.setupTokenFromFragment.set(false)
            this.statusMessage.set(this.translate.instant('setup.tokenInvalid.value'))
          } else {
            this.statusMessage.set(this.translate.instant('setup.error.value'))
          }
        }
      })
      .add(() => this.isLoading.set(false))
  }
}
