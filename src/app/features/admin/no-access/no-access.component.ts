import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/auth/auth.service';
import { AuthState } from '../../../core/auth/auth.state';
import { MenuService } from '../../../core/services/menu/menu.service';

@Component({
  selector: 'app-no-access',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="no-access-container" aria-labelledby="no-access-title">
      <div class="no-access-card">
        <div class="no-access-icon" aria-hidden="true">
          <mat-icon>lock_person</mat-icon>
        </div>

        <h1 id="no-access-title" class="no-access-title">Acceso restringido</h1>

        <p class="no-access-message">
          Tu cuenta autenticada no cuenta con permisos asignados para acceder a esta vista
          del panel administrativo. Si necesitas acceso, solicita autorización a un administrador.
        </p>

        <div class="no-access-actions">
          <a mat-stroked-button routerLink="/">
            <mat-icon>storefront</mat-icon>
            Ir al sitio público
          </a>

          <button
            mat-flat-button
            color="primary"
            type="button"
            [disabled]="isLoggingOut()"
            (click)="onLogout()"
          >
            <mat-icon>logout</mat-icon>
            Cerrar sesión
          </button>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .no-access-container {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 60vh;
        padding: 1.5rem;
      }

      .no-access-card {
        max-width: 30rem;
        width: 100%;
        padding: 2rem;
        border-radius: 0.75rem;
        background: var(--mat-sys-surface, #ffffff);
        border: 1px solid var(--mat-sys-outline-variant, #e2e8f0);
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
        text-align: center;
      }

      .no-access-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 3.5rem;
        height: 3.5rem;
        margin-bottom: 1rem;
        border-radius: 9999px;
        background: rgba(220, 38, 38, 0.1);
        color: #b91c1c;
      }

      .no-access-icon mat-icon {
        font-size: 1.75rem;
        width: 1.75rem;
        height: 1.75rem;
      }

      .no-access-title {
        margin: 0 0 0.75rem;
        font-size: 1.375rem;
        font-weight: 600;
      }

      .no-access-message {
        margin: 0 0 1.5rem;
        line-height: 1.5;
        color: var(--mat-sys-on-surface-variant, #475569);
      }

      .no-access-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        justify-content: center;
      }
    `,
  ],
})
export class NoAccessComponent {
  private readonly authService = inject(AuthService);
  private readonly authState = inject(AuthState);
  private readonly menuService = inject(MenuService);
  private readonly router = inject(Router);

  public readonly isLoggingOut = signal(false);

  public onLogout(): void {
    if (this.isLoggingOut()) {
      return;
    }

    this.isLoggingOut.set(true);
    this.authService
      .logout()
      .pipe(
        finalize(() => {
          this.menuService.clearMenu();
          this.authState.clearSession();
          this.isLoggingOut.set(false);
          this.router.navigate(['/login']);
        })
      )
      .subscribe();
  }
}
