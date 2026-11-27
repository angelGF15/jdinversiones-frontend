import {
  Component,
  input,
  output,
  signal,
  computed,
  effect,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';

export interface DateRangeValue {
  dateFrom: string | null;
  dateTo: string | null;
}

export type DateRangePreset = 'today' | 'last7' | 'last30' | 'thisMonth';

@Component({
  selector: 'app-date-range-bar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './date-range-bar.component.html',
  styleUrls: ['./date-range-bar.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DateRangeBarComponent {
  public readonly dateFrom = input<string | null>(null);
  public readonly dateTo = input<string | null>(null);
  public readonly rangeChange = output<DateRangeValue>();

  public readonly localFrom = signal<string | null>(null);
  public readonly localTo = signal<string | null>(null);

  public readonly isInvalidRange = computed<boolean>(() => {
    const from = this.localFrom();
    const to = this.localTo();
    return Boolean(from && to && from > to);
  });

  public readonly hasDates = computed<boolean>(
    () => Boolean(this.localFrom() || this.localTo())
  );

  constructor() {
    effect(() => {
      this.localFrom.set(this.dateFrom() || null);
      this.localTo.set(this.dateTo() || null);
    });
  }

  public onFromChange(value: string): void {
    const normalized = value?.trim() || null;
    this.localFrom.set(normalized);
    this.emitIfValid();
  }

  public onToChange(value: string): void {
    const normalized = value?.trim() || null;
    this.localTo.set(normalized);
    this.emitIfValid();
  }

  public applyPreset(preset: DateRangePreset, referenceDate: Date = new Date()): void {
    const end = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate()
    );
    let start = new Date(end);

    switch (preset) {
      case 'today':
        break;
      case 'last7':
        start.setDate(end.getDate() - 6);
        break;
      case 'last30':
        start.setDate(end.getDate() - 29);
        break;
      case 'thisMonth':
        start = new Date(end.getFullYear(), end.getMonth(), 1);
        break;
    }

    const fromStr = this.formatDate(start);
    const toStr = this.formatDate(end);

    this.localFrom.set(fromStr);
    this.localTo.set(toStr);
    this.rangeChange.emit({ dateFrom: fromStr, dateTo: toStr });
  }

  public clearDates(): void {
    this.localFrom.set(null);
    this.localTo.set(null);
    this.rangeChange.emit({ dateFrom: null, dateTo: null });
  }

  private emitIfValid(): void {
    if (this.isInvalidRange()) return;
    this.rangeChange.emit({
      dateFrom: this.localFrom(),
      dateTo: this.localTo(),
    });
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
