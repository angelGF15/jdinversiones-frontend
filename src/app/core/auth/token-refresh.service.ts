import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, shareReplay, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { AuthState } from './auth.state';

/**
 * Servicio singleton encargado de coordinar la rotación del refresh token.
 * Centraliza la referencia en curso para que múltiples peticiones concurrentes con 401
 * compartan una única llamada a `/auth/refresh` sin estado mutable a nivel de módulo.
 */
@Injectable({
  providedIn: 'root',
})
export class TokenRefreshService {
  private readonly authService = inject(AuthService);
  private readonly authState = inject(AuthState);
  private readonly router = inject(Router);

  private ongoingRefresh$: Observable<string> | null = null;

  public refresh(refreshToken: string): Observable<string> {
    if (!this.ongoingRefresh$) {
      this.ongoingRefresh$ = this.authService.refresh(refreshToken).pipe(
        map((response) => {
          this.authState.updateTokens({
            accessToken: response.accessToken,
            refreshToken: response.refreshToken,
          });
          if (response.profile) {
            this.authState.setProfile(response.profile);
          }
          return response.accessToken;
        }),
        catchError((refreshError) => {
          this.authState.clearSession();
          this.router.navigate(['/login']);
          return throwError(() => refreshError);
        }),
        finalize(() => {
          this.ongoingRefresh$ = null;
        }),
        shareReplay(1)
      );
    }

    return this.ongoingRefresh$;
  }
}
