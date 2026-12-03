/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { BehaviorSubject, combineLatest, defer, Observable, of } from 'rxjs'
import { catchError, filter, map, shareReplay } from 'rxjs/operators'
import { environment } from '../environments/environment'
import { Router } from '@angular/router'
import { ValidatorError, MPSVersion, RPSVersion } from '../models/models'
import { OAuthService } from 'angular-oauth2-oidc'

// A UI hint, not a credential. The Console binary's session is an HttpOnly cookie.
const SESSION_FLAG = 'sessionActive'

// The session JWT. Cloud sends it; the Console binary purges it.
const TOKEN_KEY = 'loggedInUser'

export const HANDLE_AUTH_FORM_ERRORS = new HttpContextToken<boolean>(() => false)

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient)
  private oauthService
  router = inject(Router)
  loggedInSubject$: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false)

  // With auth disabled there is no session, but every route is open.
  public canActivateProtectedRoutes$: Observable<boolean> = combineLatest([this.loggedInSubject$]).pipe(
    map(([isLoggedIn]) => isLoggedIn || environment.authDisabled)
  )

  isLoggedIn = false
  private logoutNavigationPending = false
  // Kept in memory, not history state, so a reload or Back does not show it again.
  private passwordChangedNotice = false
  // One probe per session; see isPasswordChangeSupported().
  private passwordChangeSupported$?: Observable<boolean>
  url = `${environment.mpsServer}/api/v1/authorize`

  constructor() {
    if (environment.authDisabled) {
      return
    }
    if (environment.useOAuth) {
      this.oauthService = inject(OAuthService)
    }
    // Match what login() writes, and only in the mode that writes it.
    if (environment.cloud) {
      if (!environment.useOAuth && this.getLoggedUserToken() !== '') {
        this.isLoggedIn = true
        this.loggedInSubject$.next(this.isLoggedIn)
      }
    } else {
      localStorage.removeItem(TOKEN_KEY)
      if (!environment.useOAuth && localStorage.getItem(SESSION_FLAG) === 'true') {
        this.isLoggedIn = true
        this.loggedInSubject$.next(this.isLoggedIn)
      }
    }
    if (environment.mpsServer.includes('/mps')) {
      // handles kong route
      this.url = `${environment.mpsServer}/login/api/v1/authorize`
    }
    if (environment.useOAuth && this.oauthService != null) {
      this.oauthService.events.subscribe(() => {
        this.loggedInSubject$.next(this.oauthService!.hasValidAccessToken())
      })

      this.loggedInSubject$.next(this.oauthService.hasValidAccessToken())

      this.oauthService.events
        .pipe(filter((e) => ['session_terminated', 'session_error'].includes(e.type)))
        .subscribe(() => this.logout())
    }
  }

  public runInitialLoginSequence(): Promise<void> {
    if (location.hash) {
      console.log('Encountered hash fragment, plotting as table...')
      console.table(
        location.hash
          .substr(1)
          .split('&')
          .map((kvp) => kvp.split('='))
      )
    }
    return this.oauthService!.loadDiscoveryDocument()
      .then(() => this.oauthService!.tryLogin())
      .then(() => {
        if (this.oauthService!.hasValidAccessToken()) {
          return Promise.resolve()
        }

        return this.oauthService!.silentRefresh()
          .then(() => Promise.resolve())
          .catch((result) => {
            const errorResponsesRequiringUserInteraction = [
              'interaction_required',
              'login_required',
              'account_selection_required',
              'consent_required'
            ]

            // wait for user to login manually
            if (result && result.reason && errorResponsesRequiringUserInteraction.indexOf(result.reason.error) >= 0) {
              return Promise.resolve()
            }

            // Welp, couldn't log in
            return Promise.reject(result)
          })
      })
      .then(() => {
        if (
          this.oauthService!.state &&
          this.oauthService!.state !== 'undefined' &&
          this.oauthService!.state !== 'null'
        ) {
          let stateUrl = this.oauthService!.state
          if (stateUrl.startsWith('/') === false) {
            stateUrl = decodeURIComponent(stateUrl)
          }
          console.log(`There was state of ${this.oauthService!.state}, so we are sending you to: ${stateUrl}`)
          this.router.navigateByUrl(stateUrl)
        }
      })
  }

  getLoggedUserToken(): string {
    const loggedInUser: string = localStorage.getItem(TOKEN_KEY) ?? ''
    if (loggedInUser === '') {
      return ''
    }
    try {
      // The constructor calls this, so a corrupt value must not throw.
      return JSON.parse(loggedInUser).token ?? ''
    } catch {
      return ''
    }
  }

  login(username: string, password: string): Observable<any> {
    return this.http.post<any>(this.url, { username, password }).pipe(
      map((data: any) => {
        this.passwordChangeSupported$ = undefined
        if (!environment.useOAuth) {
          this.isLoggedIn = true
          if (environment.cloud) {
            // Kong verifies the JWT, so keep a copy to send.
            localStorage.setItem(TOKEN_KEY, JSON.stringify(data))
          } else {
            // The body token is for REST clients; the browser uses the cookie.
            localStorage.setItem(SESSION_FLAG, 'true')
          }
          this.loggedInSubject$.next(this.isLoggedIn)
        }
        return data
      }),
      catchError((err: any) => {
        throw err
      })
    )
  }

  changePassword(
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(
      `${this.url}/password`,
      {
        currentPassword,
        newPassword,
        confirmPassword
      },
      { context: new HttpContext().set(HANDLE_AUTH_FORM_ERRORS, true) }
    )
  }

  // Console registers password change only for standalone auth with the keyring
  // secret backend. An empty request fails validation (400 JSON with a string
  // `error`) before anything is read or stored; other backends answer 404 or the
  // UI's index.html. Anything else, such as a 429, reads as unsupported. The
  // result is cached until the next login or logout, so the mutating endpoint is
  // probed once per session.
  isPasswordChangeSupported(): Observable<boolean> {
    if (environment.cloud || environment.useOAuth || environment.authDisabled) {
      return of(false)
    }
    this.passwordChangeSupported$ ??= this.http.post(`${this.url}/password`, {}).pipe(
      map(() => false),
      catchError((error: HttpErrorResponse) => of(error.status === 400 && typeof error.error?.error === 'string')),
      shareReplay(1)
    )
    return this.passwordChangeSupported$
  }

  // Returns true once after logout({ passwordChanged: true }).
  consumePasswordChangedNotice(): boolean {
    const notice = this.passwordChangedNotice
    this.passwordChangedNotice = false
    return notice
  }

  // Console injects the loopback setup API only while keyring first-run setup
  // is pending. Without it (config backend, or keyring already configured)
  // there is nothing to set up.
  getSetupStatus(): Observable<{ setupRequired: boolean }> {
    if (!this.setupAPIBase()) {
      return of({ setupRequired: false })
    }
    return this.setupRequest<{ setupRequired: boolean }>('/api/v1/auth/setup/status')
  }

  completeFirstRunSetup(
    token: string,
    username: string,
    password: string,
    confirmPassword: string
  ): Observable<{ status: string }> {
    return this.setupRequest<{ status: string }>('/api/v1/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, username, password, confirmPassword })
    })
  }

  // HttpClient cannot set `credentials: 'omit'` on XHR, so the setup calls use
  // fetch to keep cookies off a same-origin request. Errors keep the
  // HttpErrorResponse shape the setup page reads.
  private setupRequest<T>(path: string, init: RequestInit = {}): Observable<T> {
    const url = `${this.setupAPIBase()}${path}`
    // defer, like HttpClient, sends the request only on subscribe.
    return defer(() =>
      fetch(url, { ...init, credentials: 'omit' }).then(async (response) => {
        const body = await response.json().catch(() => null)
        if (!response.ok) {
          throw new HttpErrorResponse({ error: body, status: response.status, statusText: response.statusText, url })
        }
        return body as T
      })
    )
  }

  clearLocalSession(): void {
    this.isLoggedIn = false
    this.loggedInSubject$.next(false)
    localStorage.removeItem(SESSION_FLAG)
    localStorage.removeItem(TOKEN_KEY)
  }

  private setupAPIBase(): string {
    const runtimeConfig = window as Window & { __CONSOLE_SETUP_API__?: string }
    return runtimeConfig.__CONSOLE_SETUP_API__ || ''
  }

  logout(options?: { passwordChanged?: boolean }): void {
    if (environment.authDisabled || this.logoutNavigationPending) {
      return
    }

    const hadSession = this.isLoggedIn

    this.isLoggedIn = false
    this.loggedInSubject$.next(this.isLoggedIn)
    this.passwordChangeSupported$ = undefined
    if (options?.passwordChanged) {
      this.passwordChangedNotice = true
    }
    localStorage.removeItem(SESSION_FLAG)
    localStorage.removeItem(TOKEN_KEY)

    if (environment.useOAuth) {
      this.oauthService?.logOut()
    } else if (!environment.cloud && hadSession) {
      // Only the server can expire an HttpOnly cookie. MPS has no such route.
      this.http.post(`${this.url}/logout`, {}).subscribe({ error: () => undefined })
    }

    // A late 401 must not start a second navigation to /login.
    this.logoutNavigationPending = true
    const reset = (): void => {
      this.logoutNavigationPending = false
    }
    this.router.navigate(['/login']).then(reset, reset)
  }

  getMPSVersion(): Observable<any> {
    return this.http.get<MPSVersion>(`${environment.mpsServer}/api/v1/version`).pipe(
      catchError((err) => {
        throw err
      })
    )
  }

  getRPSVersion(): Observable<any> {
    return this.http.get<RPSVersion>(`${environment.rpsServer}/api/v1/admin/version`).pipe(
      catchError((err) => {
        throw err
      })
    )
  }

  getConsoleVersion(): Observable<any> {
    return this.http.get<RPSVersion>(`${environment.rpsServer}/version`).pipe(
      catchError((err) => {
        throw err
      })
    )
  }

  onError(err: any): string[] {
    const errorMessages: string[] = []
    if (err.error?.errors != null) {
      err.error.errors.forEach((error: ValidatorError) => {
        errorMessages.push(error.msg)
      })
    } else if (err.error?.message != null) {
      errorMessages.push(err.error.message as string)
    } else {
      errorMessages.push(err as string)
    }
    return errorMessages
  }

  compareSemver(current: string, latest: string): number {
    const parseVersion = (version: string): number[] => {
      return version.replace('v', '').split('.').map(Number)
    }

    const [
      currentMajor,
      currentMinor,
      currentPatch
    ] = parseVersion(current)
    const [
      latestMajor,
      latestMinor,
      latestPatch
    ] = parseVersion(latest)

    if (currentMajor !== latestMajor) {
      return currentMajor - latestMajor
    }

    if (currentMinor !== latestMinor) {
      return currentMinor - latestMinor
    }

    return currentPatch - latestPatch
  }
}
