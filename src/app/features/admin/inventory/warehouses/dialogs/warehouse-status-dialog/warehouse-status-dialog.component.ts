import {
  Component,
  OnInit,
  DestroyRef,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { WarehousesService } from '../../../../../../core/services/warehouses/warehouses.service';
import {
  Warehouse,
  WarehouseStatus,
  WarehouseStatusCode,
} from '../../../../../../core/models/warehouse.models';

export interface WarehouseStatusDialogData {
  warehouse: Warehouse;
  statuses?: WarehouseStatus[];
}

export interface WarehouseStatusOptionDisplay {
  code: WarehouseStatusCode;
  name: string;
  icon: string;
  description: string;
}

@Component({
  selector: 'app-warehouse-status-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
  ],
  templateUrl: './warehouse-status-dialog.component.html',
  styleUrls: ['./warehouse-status-dialog.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseStatusDialogComponent implements OnInit {
  public readonly dialogRef = inject(MatDialogRef<WarehouseStatusDialogComponent>);
  public readonly data: WarehouseStatusDialogData = inject(MAT_DIALOG_DATA);
  private readonly warehousesService = inject(WarehousesService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  public readonly selectedStatusCode = signal<WarehouseStatusCode>(
    this.data?.warehouse?.statusCode ?? 'active'
  );
  public readonly isSubmitting = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);
  public readonly catalogStatuses = signal<WarehouseStatus[]>(this.data?.statuses ?? []);

  public readonly totalStockUnits = computed(() => {
    const wh = this.data?.warehouse;
    if (!wh) return 0;
    return (wh.totalUnitsAvailable ?? 0) + (wh.totalUnitsReserved ?? 0);
  });

  public readonly hasStock = computed(() => this.totalStockUnits() > 0);
  public readonly isMainWarehouse = computed(() => !!this.data?.warehouse?.isMain);

  public readonly statusOptions = computed<WarehouseStatusOptionDisplay[]>(() => {
    const catalog = this.catalogStatuses();
    const nameFor = (code: WarehouseStatusCode, fallback: string): string => {
      const found = catalog.find((s) => s.code === code);
      return found?.name || fallback;
    };

    return [
      {
        code: 'active',
        name: nameFor('active', 'Activo'),
        icon: 'check_circle',
        description:
          'Operativo para recibir nuevos lotes, registrar entradas, salidas y ajustes en Kardex.',
      },
      {
        code: 'maintenance',
        name: nameFor('maintenance', 'Mantenimiento'),
        icon: 'build',
        description:
          'Conserva el inventario actual temporalmente, pero bloquea nuevos lotes y movimientos.',
      },
      {
        code: 'inactive',
        name: nameFor('inactive', 'Inactivo'),
        icon: 'pause_circle',
        description:
          'Pausa operativa temporal. Mantiene el stock registrado pero impide nuevas operaciones.',
      },
      {
        code: 'closed',
        name: nameFor('closed', 'Cerrado'),
        icon: 'cancel',
        description:
          'Baja lógica definitiva. Exige que las unidades disponibles y reservadas sean iguales a 0.',
      },
    ];
  });

  public readonly hasChanged = computed(() => {
    return this.selectedStatusCode() !== this.data?.warehouse?.statusCode;
  });

  public readonly currentOption = computed(() => {
    return (
      this.statusOptions().find((opt) => opt.code === this.selectedStatusCode()) ??
      this.statusOptions()[0]
    );
  });

  ngOnInit(): void {
    if (this.catalogStatuses().length === 0) {
      this.warehousesService
        .listStatuses()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (statuses) => this.catalogStatuses.set(statuses),
          error: () => {},
        });
    }
  }

  public isOptionDisabled(code: WarehouseStatusCode): boolean {
    if (this.isMainWarehouse() && code !== 'active') {
      return true;
    }
    if (code === 'closed' && this.hasStock()) {
      return true;
    }
    return false;
  }

  public selectStatus(code: WarehouseStatusCode): void {
    if (this.isSubmitting() || this.isOptionDisabled(code)) return;
    this.selectedStatusCode.set(code);
    this.errorMessage.set(null);
  }

  public onSubmit(): void {
    if (!this.hasChanged() || this.isSubmitting() || this.isOptionDisabled(this.selectedStatusCode())) {
      return;
    }

    const wh = this.data.warehouse;
    const targetStatus = this.selectedStatusCode();

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.warehousesService
      .setStatus(wh.id, targetStatus)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updatedWarehouse) => {
          this.isSubmitting.set(false);
          const optionName = this.currentOption().name;

          this.snackBar.open(
            `Estado de "${wh.name}" cambiado a ${optionName} exitosamente`,
            'Cerrar',
            { duration: 4000, horizontalPosition: 'right', verticalPosition: 'top' }
          );

          this.dialogRef.close(updatedWarehouse);
        },
        error: (err: HttpErrorResponse) => {
          this.isSubmitting.set(false);
          const msg = Array.isArray(err?.error?.message)
            ? err.error.message.join(' · ')
            : err?.error?.message ?? 'Ocurrió un error al actualizar el estado del almacén.';
          this.errorMessage.set(msg);
        },
      });
  }

  public onCancel(): void {
    this.dialogRef.close(null);
  }
}
