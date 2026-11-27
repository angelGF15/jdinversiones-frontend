import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { CartService } from '../../../core/services/cart/cart.service';
import { BrandingService } from '../../../core/services/branding/branding.service';
import { SeoService } from '../../../core/services/seo/seo.service';
import {
  buildWhatsAppUrl,
  formatPublicPrice,
} from '../../../core/services/public-catalog/public-catalog.service';
import {
  CheckoutAddressInput,
  CheckoutRequest,
  HONDURAS_DEPARTMENTS,
  PublicPaymentMethod,
} from '../../../core/models/public-checkout.models';

export const OTHER_CITY_VALUE = '__other__';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_CHARS = /^[+\d\s()-]+$/;

export function optionalEmailValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = String(control.value ?? '').trim();
    if (!raw) {
      return null;
    }
    return EMAIL_PATTERN.test(raw) ? null : { email: true };
  };
}

export function optionalPhoneValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = String(control.value ?? '').trim();
    if (!raw) {
      return null;
    }
    const digits = raw.replace(/\D/g, '');
    if (!PHONE_ALLOWED_CHARS.test(raw) || digits.length < 7 || digits.length > 15) {
      return { phone: true };
    }
    return null;
  };
}

export function atLeastOneContactValidator(): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const email = String(group.get('email')?.value ?? '').trim();
    const phone = String(group.get('phone')?.value ?? '').trim();
    if (!email && !phone) {
      return { atLeastOneContact: true };
    }
    return null;
  };
}

@Component({
  selector: 'app-checkout-page',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule, MatIconModule],
  templateUrl: './checkout-page.component.html',
  styleUrls: ['./checkout-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutPageComponent implements OnInit {
  public readonly cartService = inject(CartService);
  public readonly brandingService = inject(BrandingService);
  private readonly seoService = inject(SeoService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  public readonly departments = HONDURAS_DEPARTMENTS;
  public readonly otherCityValue = OTHER_CITY_VALUE;

  public readonly currentStep = signal<1 | 2>(1);
  public readonly step1Submitted = signal(false);
  public readonly step2Submitted = signal(false);

  public readonly paymentMethods = signal<PublicPaymentMethod[]>([]);
  public readonly paymentMethodsLoading = signal(false);
  public readonly paymentMethodsError = signal<string | null>(null);
  public readonly selectedPaymentMethodId = signal<string>('');

  public readonly shippingCities = signal<string[]>([]);
  public readonly billingCities = signal<string[]>([]);
  public readonly shippingUseCustomCity = signal(false);
  public readonly billingUseCustomCity = signal(false);
  public readonly billingSameAsShipping = signal(true);

  public readonly submitting = signal(false);
  public readonly submitError = signal<string | null>(null);
  public readonly submitErrorIsStockConflict = signal(false);
  public readonly failedImageIds = signal<Record<string, boolean>>({});

  public readonly contactGroup = this.fb.nonNullable.group(
    {
      firstName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
      lastName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
      email: ['', [optionalEmailValidator()]],
      phone: ['', [optionalPhoneValidator()]],
    },
    { validators: [atLeastOneContactValidator()] }
  );

  public readonly shippingAddressGroup = this.fb.nonNullable.group({
    department: ['', [Validators.required]],
    city: ['', [Validators.required]],
    customCity: [''],
    addressLine: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(250)]],
    country: ['Honduras', [Validators.required]],
    postalCode: ['', [Validators.maxLength(20)]],
  });

  public readonly billingContactGroup = this.fb.nonNullable.group({
    firstName: [''],
    lastName: [''],
    email: ['', [optionalEmailValidator()]],
    phone: ['', [optionalPhoneValidator()]],
  });

  public readonly billingAddressGroup = this.fb.nonNullable.group({
    department: [''],
    city: [''],
    customCity: [''],
    addressLine: [''],
    country: ['Honduras'],
    postalCode: ['', [Validators.maxLength(20)]],
  });

  public readonly checkoutForm = this.fb.nonNullable.group({
    contact: this.contactGroup,
    shippingAddress: this.shippingAddressGroup,
    saveCustomer: [false],
    paymentMethodId: ['', [Validators.required]],
    billingSameAsShipping: [true],
    billingContact: this.billingContactGroup,
    billingAddress: this.billingAddressGroup,
    notes: ['', [Validators.maxLength(500)]],
  });

  public readonly currencySymbol = computed(
    () => this.cartService.currency().symbol || this.brandingService.currencySymbol()
  );

  public readonly formattedSubtotal = computed(() =>
    formatPublicPrice(this.cartService.subtotal(), this.currencySymbol())
  );

  public readonly selectedPaymentMethod = computed(() => {
    const id = this.selectedPaymentMethodId();
    return this.paymentMethods().find((m) => m.id === id) ?? null;
  });

  public readonly isEmptyCart = computed(
    () => !this.cartService.loading() && this.cartService.items().length === 0
  );

  public readonly whatsappHelpUrl = computed(() => {
    const rawPhone = this.brandingService.contact()?.whatsapp;
    if (!rawPhone) {
      return null;
    }

    const items = this.cartService.items();
    const sym = this.currencySymbol();
    if (items.length === 0) {
      return buildWhatsAppUrl(
        rawPhone,
        `Hola ${this.brandingService.companyName()}, necesito ayuda con mi compra en la tienda en línea.`
      );
    }

    const lines = items.map(
      (item) => `• ${item.quantity}x ${item.name} (${formatPublicPrice(item.lineSubtotal, sym)})`
    );
    const message = `Hola ${this.brandingService.companyName()}, tengo una consulta mientras finalizo mi pedido:\n${lines.join('\n')}\nTotal estimado: ${this.formattedSubtotal()}`;
    return buildWhatsAppUrl(rawPhone, message);
  });

  public ngOnInit(): void {
    this.seoService.updateTags({
      title: 'Finalizar pedido',
      description: `Completa tus datos de contacto, dirección de entrega y método de pago asistido en ${this.brandingService.companyName()}.`,
      path: '/checkout',
      noIndex: true,
    });

    this.setupFormSubscriptions();

    if (this.isBrowser) {
      if (!this.cartService.cart() && !this.cartService.loading()) {
        this.cartService
          .loadCart()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe();
      }
      this.loadPaymentMethods();
    }
  }

  public formatPrice(amount: number): string {
    return formatPublicPrice(amount, this.currencySymbol());
  }

  public onImageError(itemId: string): void {
    this.failedImageIds.update((map) => ({ ...map, [itemId]: true }));
  }

  public loadPaymentMethods(): void {
    this.paymentMethodsLoading.set(true);
    this.paymentMethodsError.set(null);

    this.cartService
      .getPaymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (methods) => {
          this.paymentMethods.set(methods);
          this.paymentMethodsLoading.set(false);
          if (methods.length > 0 && !this.checkoutForm.controls.paymentMethodId.value) {
            this.selectPaymentMethod(methods[0].id);
          }
        },
        error: () => {
          this.paymentMethodsLoading.set(false);
          this.paymentMethodsError.set(
            'No pudimos cargar los métodos de pago disponibles. Intenta recargar.'
          );
        },
      });
  }

  public selectPaymentMethod(methodId: string): void {
    this.checkoutForm.controls.paymentMethodId.setValue(methodId);
    this.checkoutForm.controls.paymentMethodId.markAsTouched();
    this.selectedPaymentMethodId.set(methodId);
  }

  public goToStep2(): void {
    this.step1Submitted.set(true);
    this.contactGroup.markAllAsTouched();
    this.shippingAddressGroup.markAllAsTouched();
    this.contactGroup.updateValueAndValidity();
    this.shippingAddressGroup.updateValueAndValidity();

    if (this.contactGroup.invalid || this.shippingAddressGroup.invalid) {
      return;
    }

    this.submitError.set(null);
    this.submitErrorIsStockConflict.set(false);
    this.currentStep.set(2);
    if (this.isBrowser && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  public goToStep1(): void {
    this.currentStep.set(1);
    this.submitError.set(null);
  }

  public onStepIndicatorClick(target: 1 | 2): void {
    if (target === 1) {
      this.goToStep1();
    } else if (this.currentStep() === 1) {
      this.goToStep2();
    }
  }

  public showContactGroupError(): boolean {
    const emailTouched = this.contactGroup.controls.email.touched;
    const phoneTouched = this.contactGroup.controls.phone.touched;
    return (
      this.contactGroup.hasError('atLeastOneContact') &&
      (this.step1Submitted() || (emailTouched && phoneTouched))
    );
  }

  public showBillingContactGroupError(): boolean {
    if (this.billingSameAsShipping()) return false;
    const emailTouched = this.billingContactGroup.controls.email.touched;
    const phoneTouched = this.billingContactGroup.controls.phone.touched;
    return (
      this.billingContactGroup.hasError('atLeastOneContact') &&
      (this.step2Submitted() || (emailTouched && phoneTouched))
    );
  }

  public isFieldInvalid(group: FormGroup, controlName: string, step: 1 | 2): boolean {
    const control = group.get(controlName);
    if (!control) return false;
    const submitted = step === 1 ? this.step1Submitted() : this.step2Submitted();
    return control.invalid && (control.touched || submitted);
  }

  public submitOrder(): void {
    this.step1Submitted.set(true);
    this.step2Submitted.set(true);
    this.submitError.set(null);
    this.submitErrorIsStockConflict.set(false);

    this.checkoutForm.markAllAsTouched();
    this.checkoutForm.updateValueAndValidity();

    if (this.cartService.hasStockIssues()) {
      this.submitError.set(
        'Tu carrito tiene artículos con stock insuficiente. Ajusta las cantidades en el carrito antes de confirmar.'
      );
      this.submitErrorIsStockConflict.set(true);
      return;
    }

    if (this.contactGroup.invalid || this.shippingAddressGroup.invalid) {
      this.currentStep.set(1);
      return;
    }

    if (this.checkoutForm.invalid) {
      return;
    }

    const payload = this.buildCheckoutPayload();
    this.submitting.set(true);

    this.cartService
      .submitCheckout(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => {
          this.submitting.set(false);
          this.router.navigate(['/pedido-confirmado', order.orderNumber], {
            state: { order },
          });
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.handleSubmitError(err);
        },
      });
  }

  private setupFormSubscriptions(): void {
    this.shippingAddressGroup.controls.department.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((dept) => {
        const cities = this.getCitiesForDepartment(dept);
        this.shippingCities.set(cities);
        const currentCity = this.shippingAddressGroup.controls.city.value;
        if (currentCity && currentCity !== OTHER_CITY_VALUE && !cities.includes(currentCity)) {
          this.shippingAddressGroup.controls.city.setValue('');
        }
      });

    this.shippingAddressGroup.controls.city.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((city) => {
        const useCustom = city === OTHER_CITY_VALUE;
        this.shippingUseCustomCity.set(useCustom);
        const customCtrl = this.shippingAddressGroup.controls.customCity;
        if (useCustom) {
          customCtrl.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(100)]);
        } else {
          customCtrl.clearValidators();
          customCtrl.setValue('', { emitEvent: false });
        }
        customCtrl.updateValueAndValidity({ emitEvent: false });
      });

    this.billingAddressGroup.controls.department.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((dept) => {
        const cities = this.getCitiesForDepartment(dept);
        this.billingCities.set(cities);
        const currentCity = this.billingAddressGroup.controls.city.value;
        if (currentCity && currentCity !== OTHER_CITY_VALUE && !cities.includes(currentCity)) {
          this.billingAddressGroup.controls.city.setValue('');
        }
      });

    this.billingAddressGroup.controls.city.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((city) => {
        const useCustom = city === OTHER_CITY_VALUE;
        this.billingUseCustomCity.set(useCustom);
        this.syncBillingValidators(!this.billingSameAsShipping());
      });

    this.checkoutForm.controls.billingSameAsShipping.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((same) => {
        this.billingSameAsShipping.set(same);
        this.syncBillingValidators(!same);
      });

    this.checkoutForm.controls.paymentMethodId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        this.selectedPaymentMethodId.set(id);
      });
  }

  private syncBillingValidators(requireBilling: boolean): void {
    const bc = this.billingContactGroup.controls;
    const ba = this.billingAddressGroup.controls;

    if (requireBilling) {
      bc.firstName.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(80)]);
      bc.lastName.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(80)]);
      this.billingContactGroup.setValidators([atLeastOneContactValidator()]);
      ba.department.setValidators([Validators.required]);
      ba.city.setValidators([Validators.required]);
      ba.addressLine.setValidators([Validators.required, Validators.minLength(5), Validators.maxLength(250)]);
      ba.country.setValidators([Validators.required]);
      if (ba.city.value === OTHER_CITY_VALUE) {
        ba.customCity.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(100)]);
      } else {
        ba.customCity.clearValidators();
      }
    } else {
      bc.firstName.clearValidators();
      bc.lastName.clearValidators();
      this.billingContactGroup.clearValidators();
      ba.department.clearValidators();
      ba.city.clearValidators();
      ba.customCity.clearValidators();
      ba.addressLine.clearValidators();
      ba.country.clearValidators();
    }

    Object.values(bc).forEach((c) => c.updateValueAndValidity({ emitEvent: false }));
    Object.values(ba).forEach((c) => c.updateValueAndValidity({ emitEvent: false }));
    this.billingContactGroup.updateValueAndValidity({ emitEvent: false });
    this.billingAddressGroup.updateValueAndValidity({ emitEvent: false });
  }

  private getCitiesForDepartment(department: string): string[] {
    const match = this.departments.find((item) => item.department === department);
    return match ? [...match.cities] : [];
  }

  private buildAddressPayload(group: typeof this.shippingAddressGroup): CheckoutAddressInput {
    const raw = group.getRawValue();
    const resolvedCity =
      raw.city === OTHER_CITY_VALUE ? raw.customCity.trim() : raw.city.trim();
    const postal = raw.postalCode.trim();

    return {
      addressLine: raw.addressLine.trim(),
      city: resolvedCity,
      department: raw.department.trim(),
      country: raw.country.trim() || 'Honduras',
      postalCode: postal || null,
    };
  }

  private buildCheckoutPayload(): CheckoutRequest {
    const contact = this.contactGroup.getRawValue();
    const rawForm = this.checkoutForm.getRawValue();
    const sameAsShipping = rawForm.billingSameAsShipping;
    const trimmedEmail = contact.email.trim();
    const trimmedPhone = contact.phone.trim();
    const trimmedNotes = rawForm.notes.trim();

    const payload: CheckoutRequest = {
      paymentMethodId: rawForm.paymentMethodId,
      firstName: contact.firstName.trim(),
      lastName: contact.lastName.trim(),
      email: trimmedEmail || null,
      phone: trimmedPhone || null,
      shippingAddress: this.buildAddressPayload(this.shippingAddressGroup),
      billingSameAsShipping: sameAsShipping,
      saveCustomer: rawForm.saveCustomer,
      notes: trimmedNotes || null,
    };

    if (!sameAsShipping) {
      const bc = this.billingContactGroup.getRawValue();
      payload.billingContact = {
        firstName: bc.firstName.trim(),
        lastName: bc.lastName.trim(),
        email: bc.email.trim() || null,
        phone: bc.phone.trim() || null,
      };
      payload.billingAddress = this.buildAddressPayload(this.billingAddressGroup);
    }

    return payload;
  }

  private handleSubmitError(err: unknown): void {
    if (err instanceof HttpErrorResponse) {
      const rawMessage = err.error?.message;
      const parsedMessage = Array.isArray(rawMessage)
        ? rawMessage.join(' · ')
        : typeof rawMessage === 'string' && rawMessage.trim()
          ? rawMessage.trim()
          : '';

      const isConflictOrStock =
        err.status === 409 ||
        (err.status === 400 && /stock|existencia|inventario|disponib|carrito/i.test(parsedMessage));

      this.submitErrorIsStockConflict.set(isConflictOrStock);

      if (parsedMessage) {
        this.submitError.set(parsedMessage);
      } else if (err.status === 409) {
        this.submitError.set(
          'Uno o más productos cambiaron de disponibilidad mientras completabas el pedido. Revisa tu carrito.'
        );
      } else if (err.status === 400) {
        this.submitError.set(
          'Verifica que todos los campos requeridos estén completos e intenta nuevamente.'
        );
      } else {
        this.submitError.set(
          'Ocurrió un inconveniente al registrar tu pedido. Intenta de nuevo o escríbenos por WhatsApp.'
        );
      }

      if (isConflictOrStock && this.isBrowser) {
        this.cartService
          .loadCart()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe();
      }
      return;
    }

    this.submitError.set(
      'No se pudo confirmar tu pedido en este momento. Intenta de nuevo o contáctanos por WhatsApp.'
    );
  }
}
