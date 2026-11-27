import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ConfigService } from '../../../../core/services/config/config.service';
import { AdminPaymentMethod } from '../../../../core/models/config.models';

@Component({
  selector: 'app-config-payment-methods',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './config-payment-methods.component.html',
  styleUrls: ['./config-payment-methods.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfigPaymentMethodsComponent implements OnInit {
  public readonly canEdit = input<boolean>(false);

  private readonly configService = inject(ConfigService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly methods = signal<AdminPaymentMethod[]>([]);
  public readonly draftInstructions = signal<Record<string, string>>({});
  public readonly isLoading = signal<boolean>(false);
  public readonly savingId = signal<string | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly successMessage = signal<string | null>(null);

  public readonly activeCount = computed(
    () => this.methods().filter((m) => m.isActive).length
  );

  public ngOnInit(): void {
    this.loadMethods();
  }

  public loadMethods(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.configService
      .listPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.methods.set(items);
          const drafts: Record<string, string> = {};
          for (const item of items) {
            drafts[item.id] = item.instructions ?? '';
          }
          this.draftInstructions.set(drafts);
          this.isLoading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            this.extractMessage(err, 'No se pudieron cargar los métodos de pago.')
          );
        },
      });
  }

  public onInstructionChange(id: string, value: string): void {
    this.draftInstructions.update((map) => ({ ...map, [id]: value }));
  }

  public getDraftInstruction(id: string): string {
    return this.draftInstructions()[id] ?? '';
  }

  public hasInstructionChanges(method: AdminPaymentMethod): boolean {
    const current = (method.instructions ?? '').trim();
    const draft = this.getDraftInstruction(method.id).trim();
    return current !== draft;
  }

  public isLastActive(method: AdminPaymentMethod): boolean {
    return method.isActive && this.activeCount() <= 1;
  }

  public saveInstructions(method: AdminPaymentMethod): void {
    if (!this.canEdit() || this.savingId() === method.id) return;

    const trimmed = this.getDraftInstruction(method.id).trim();
    const instructions = trimmed.length > 0 ? trimmed : null;

    this.savingId.set(method.id);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.configService
      .updatePaymentMethod(method.id, { instructions })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.applyUpdatedMethod(updated);
          const msg = `Instrucciones de "${updated.name}" guardadas correctamente.`;
          this.successMessage.set(msg);
          this.openSnack(msg);
        },
        error: (err: HttpErrorResponse) => {
          this.savingId.set(null);
          const msg = this.extractMessage(
            err,
            `No se pudieron guardar las instrucciones de "${method.name}".`
          );
          this.errorMessage.set(msg);
          this.openSnack(msg, 'Entendido', 5000);
        },
      });
  }

  public toggleActive(method: AdminPaymentMethod): void {
    if (!this.canEdit() || this.savingId() === method.id) return;

    const nextActive = !method.isActive;
    this.savingId.set(method.id);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.configService
      .updatePaymentMethod(method.id, { isActive: nextActive })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.applyUpdatedMethod(updated);
          const msg = `Método "${updated.name}" ${updated.isActive ? 'activado' : 'desactivado'} correctamente.`;
          this.successMessage.set(msg);
          this.openSnack(msg);
        },
        error: (err: HttpErrorResponse) => {
          this.savingId.set(null);
          const msg =
            err.status === 409
              ? 'No es posible desactivar el último método de pago activo'
              : this.extractMessage(
                  err,
                  `No se pudo cambiar el estado de "${method.name}".`
                );
          this.errorMessage.set(msg);
          this.openSnack(msg, 'Entendido', 5000);
        },
      });
  }

  private applyUpdatedMethod(updated: AdminPaymentMethod): void {
    this.savingId.set(null);
    this.methods.update((list) =>
      list.map((item) => (item.id === updated.id ? updated : item))
    );
    this.draftInstructions.update((map) => ({
      ...map,
      [updated.id]: updated.instructions ?? '',
    }));
  }

  private openSnack(message: string, action = 'Cerrar', duration = 4000): void {
    this.snackBar.open(message, action, {
      duration,
      horizontalPosition: 'right',
      verticalPosition: 'top',
    });
  }

  private extractMessage(err: HttpErrorResponse, fallback: string): string {
    if (err.error?.message) {
      return Array.isArray(err.error.message)
        ? err.error.message.join(' · ')
        : String(err.error.message);
    }
    return fallback;
  }
}
