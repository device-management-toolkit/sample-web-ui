import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http'
import { catchError, of, throwError } from 'rxjs'
import { DialogContentComponent } from './shared/dialog-content/dialog-content.component'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MatDialog } from '@angular/material/dialog'
import { AuthService, HANDLE_AUTH_FORM_ERRORS } from './auth.service'
import { inject } from '@angular/core'
import { TranslateService } from '@ngx-translate/core'

// A request the user did not start (e.g. a poll): its caller handles a 504, so no snackbar.
export const BACKGROUND_REQUEST = new HttpContextToken<boolean>(() => false)

export const errorHandlingInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService)
  const dialog = inject(MatDialog)
  const snackbar = inject(MatSnackBar)
  const translate = inject(TranslateService)

  // Read when the request is sent: an earlier 401's logout() may clear it first.
  const sentWithSession = authService.isLoggedIn

  return next(request).pipe(
    catchError((error: any) => {
      if (error instanceof HttpErrorResponse) {
        // Credential rejection is not session expiry.
        if (
          request.context.get(HANDLE_AUTH_FORM_ERRORS) &&
          error.status === 401 &&
          error.error?.error === 'invalid credentials'
        ) {
          return throwError(() => error)
        }

        if (error.status === 401) {
          // A 401 on a request sent with a session means it expired (console#993).
          // Console sends no exp field, so the flag decides. logout() clears it,
          // so parallel failures show the message once.
          if (authService.isLoggedIn || error.error?.exp === 'token expired') {
            dialog.open(DialogContentComponent, { data: { name: translate.instant('error.sessionTimedOut.value') } })
          }
          authService.logout()
          if (sentWithSession) {
            // The user is on their way to /login; the caller need not report it too.
            return of()
          }
        } else if (error.status === 409 && request.url.includes('/api/v1/devices/resolve/')) {
          // The devices list handles this one itself: it offers to delete the duplicate entry.
        } else if (
          error.status === 409 &&
          request.method === 'POST' &&
          request.url.split('?')[0].endsWith('/api/v1/devices')
        ) {
          // The Add Device dialog handles this one itself: the device already has a record.
        } else if (error.status === 412 || error.status === 409) {
          dialog.open(DialogContentComponent, {
            data: { name: translate.instant('error.itemModified.value') }
          })
        } else if (error.status === 504 && !request.context.get(BACKGROUND_REQUEST)) {
          snackbar.open(
            translate.instant('error.deviceNotResponding.value'),
            translate.instant('common.dismiss.value'),
            {
              duration: 5000
            }
          )
          return of()
        }
      }
      return throwError(() => error)
    })
  )
}
