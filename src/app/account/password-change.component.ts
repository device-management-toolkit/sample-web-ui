/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Component, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms'
import { MatButton } from '@angular/material/button'
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card'
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field'
import { MatInput } from '@angular/material/input'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { AuthService } from '../auth.service'
import { adminPasswordValidator } from '../shared/admin-password.validator'
import { passwordConfirmationErrorState } from '../shared/password-confirmation-error-state'

interface PasswordChangeError {
  status?: number
  error?: { error?: unknown }
}

// Console's error texts (internal/usecase/adminauth), mapped to translation keys
// so the page never shows untranslated server wording.
const consoleErrorKeys: Record<number, Record<string, string>> = {
  400: {
    'new password must differ from current password': 'samePassword',
    'password confirmation does not match': 'mismatch',
    'new password must be at least 8 characters and contain a lowercase letter, an uppercase letter, a digit, and a symbol':
      'weakPassword'
  },
  500: {
    'password storage is unavailable': 'storageUnavailable'
  }
}

function errorMessageKey(error: PasswordChangeError): string {
  if (error.status === 401) {
    return 'incorrectCurrent'
  }
  const text = error.error?.error
  return (typeof text === 'string' && error.status != null && consoleErrorKeys[error.status]?.[text]) || 'error'
}

@Component({
  selector: 'app-password-change',
  templateUrl: './password-change.component.html',
  styleUrls: ['./password-change.component.scss'],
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
export class PasswordChangeComponent {
  private readonly authService = inject(AuthService)
  private readonly formBuilder = inject(FormBuilder)
  private readonly translate = inject(TranslateService)

  readonly isLoading = signal(false)
  readonly supported = signal(true)
  readonly statusMessage = signal('')
  readonly statusIsError = signal(false)
  readonly form = this.formBuilder.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, adminPasswordValidator]],
    confirmPassword: ['', Validators.required]
  })
  readonly confirmationErrorState = passwordConfirmationErrorState(() => this.confirmationMismatch)

  constructor() {
    this.authService.isPasswordChangeSupported().subscribe((supported) => {
      this.supported.set(supported)
    })
    // A server error describes the last submit; drop it once the user edits the form.
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.statusIsError()) {
        this.statusMessage.set('')
        this.statusIsError.set(false)
      }
    })
  }

  get confirmationMismatch(): boolean {
    const { newPassword, confirmPassword } = this.form.getRawValue()
    return confirmPassword.length > 0 && newPassword !== confirmPassword
  }

  submit(): void {
    this.form.markAllAsTouched()
    if (this.form.invalid || this.confirmationMismatch) {
      return
    }

    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue()
    this.isLoading.set(true)
    this.statusMessage.set('')

    this.authService
      .changePassword(currentPassword, newPassword, confirmPassword)
      .subscribe({
        next: () => {
          this.statusIsError.set(false)
          this.form.reset()
          // The login page shows the confirmation; this page is left immediately.
          this.authService.logout({ passwordChanged: true })
        },
        error: (error: PasswordChangeError) => {
          this.statusIsError.set(true)
          this.statusMessage.set(this.translate.instant(`account.passwordChange.${errorMessageKey(error)}.value`))
        }
      })
      .add(() => this.isLoading.set(false))
  }
}
