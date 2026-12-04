/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Component, inject, signal } from '@angular/core'
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms'
import { MatButton } from '@angular/material/button'
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card'
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field'
import { MatInput } from '@angular/material/input'
import { environment } from '../../environments/environment'
import { AuthService } from '../auth.service'
import { adminPasswordValidator } from '../shared/admin-password.validator'
import { passwordConfirmationErrorState } from '../shared/password-confirmation-error-state'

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
    ReactiveFormsModule
  ]
})
export class SetupComponent {
  private readonly authService = inject(AuthService)
  private readonly formBuilder = inject(FormBuilder)

  readonly isLoading = signal(false)
  readonly setupRequired = signal(false)
  readonly statusMessage = signal('')
  readonly statusIsError = signal(false)
  readonly setupTokenFromFragment = signal(false)
  readonly form = this.formBuilder.nonNullable.group({
    setupToken: ['', Validators.required],
    username: ['', Validators.required],
    password: ['', [Validators.required, adminPasswordValidator]],
    confirmPassword: ['', Validators.required]
  })
  readonly confirmationErrorState = passwordConfirmationErrorState(() => this.confirmationMismatch)

  private setupToken = ''

  constructor() {
    this.setupToken = window.location.hash.slice(1)
    this.setupTokenFromFragment.set(Boolean(this.setupToken))
    if (this.setupToken) {
      this.form.controls.setupToken.setValue(this.setupToken)
    }
    window.history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`)

    this.isLoading.set(true)
    this.authService
      .getSetupStatus()
      .subscribe({
        next: (status) => {
          this.setupRequired.set(status.setupRequired)
          if (!status.setupRequired) {
            this.setupToken = ''
            this.statusMessage.set($localize`Setup is already complete. Sign in with your administrator credentials.`)
          }
        },
        error: () => {
          this.statusIsError.set(true)
          this.statusMessage.set($localize`The local setup service is unavailable. Open this page on the Console host.`)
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
          this.authService.clearLocalSession()
          const runtimeConfig = window as Window & { __CONSOLE_SIGN_IN_URL__?: string }
          const signInBase = runtimeConfig.__CONSOLE_SIGN_IN_URL__ || environment.mpsServer || window.location.origin
          window.location.replace(new URL('/login', signInBase).href)
        },
        error: (error: { status?: number; error?: { code?: string } }) => {
          const code = error.error?.code
          this.statusIsError.set(true)
          if (error.status === 409 || code === 'SETUP_ALREADY_COMPLETED') {
            this.statusMessage.set($localize`Setup is already complete. Sign in with your administrator credentials.`)
            this.setupRequired.set(false)
            this.setupToken = ''
          } else if (code === 'SETUP_TOKEN_EXPIRED') {
            // A restart issues a new token on a new port, so this page cannot be reused.
            this.statusMessage.set(
              $localize`The setup token has expired. Restart Console and open the new setup URL it prints.`
            )
          } else if (error.status === 401 || code === 'INVALID_SETUP_TOKEN') {
            // The fragment is already cleared, so let the user paste the right token.
            this.setupTokenFromFragment.set(false)
            this.statusMessage.set(
              $localize`The setup token is not valid. Check the token printed in the Console terminal.`
            )
          } else {
            this.statusMessage.set($localize`Setup could not be completed. Check the credentials and try again.`)
          }
        }
      })
      .add(() => this.isLoading.set(false))
  }
}
