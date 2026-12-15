import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ApiErrorNormalized,
  CommandeResponse,
  CreatePaiementRequest,
  PaiementResponse,
  StatutCommande,
  TypePaiement,
} from '../../core/models/foodexpress.models';
import { AuthService } from '../../core/services/auth.service';
import { FoodExpressApiService } from '../../core/services/foodexpress-api.service';
import { ErrorBannerComponent } from '../../shared/components/error-banner.component';
import { LifecycleTrackerComponent } from '../../shared/components/lifecycle-tracker.component';
import { OrderFormModalComponent } from '../../shared/components/order-form-modal.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';
import { getOrderTransitions } from './order-flow.helpers';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    CurrencyPipe,
    DatePipe,
    StatusBadgeComponent,
    LifecycleTrackerComponent,
    ErrorBannerComponent,
    OrderFormModalComponent,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.css',
})
export class OrderDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(FoodExpressApiService);
  readonly auth = inject(AuthService);

  readonly order = signal<CommandeResponse | null>(null);
  readonly loading = signal(true);
  readonly updating = signal(false);
  readonly deleting = signal(false);
  readonly confirmDelete = signal(false);
  readonly editModalOpen = signal(false);
  readonly error = signal<ApiErrorNormalized | null>(null);

  readonly payment = signal<PaiementResponse | null>(null);
  readonly paymentLoading = signal(false);
  readonly paymentSubmitting = signal(false);
  readonly paymentError = signal<ApiErrorNormalized | null>(null);

  readonly paymentTypes: { value: TypePaiement; label: string; hint: string }[] = [
    {
      value: 'EN_LIGNE_SIMULE',
      label: 'EN_LIGNE_SIMULE',
      hint: 'Simulated online gateway authorization',
    },
    {
      value: 'CARTE',
      label: 'CARTE',
      hint: 'Card payment authorization',
    },
    {
      value: 'ESPECES',
      label: 'ESPECES',
      hint: 'Cash on delivery collection',
    },
  ];

  readonly paymentForm = this.fb.nonNullable.group({
    commandeId: [0, [Validators.required, Validators.min(1)]],
    clientId: [0, [Validators.required, Validators.min(1)]],
    montant: [0, [Validators.required, Validators.min(0.01)]],
    type: ['EN_LIGNE_SIMULE' as TypePaiement, [Validators.required]],
  });

  readonly transitions = computed(() => {
    const ord = this.order();
    if (!ord) return [];
    return getOrderTransitions(ord.statut, this.auth.activeRole());
  });

  readonly linesSubtotal = computed(() => {
    const ord = this.order();
    if (!ord) return 0;
    return ord.lignes.reduce((sum, l) => sum + l.sousTotal, 0);
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe(() => this.loadOrder());
  }

  isModifiable(statut: StatutCommande): boolean {
    return statut === 'CREEE' || statut === 'CONFIRMEE';
  }

  canDeleteOrCancel(statut: StatutCommande): boolean {
    return statut !== 'LIVREE';
  }

  loadOrder(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.loading.set(true);
    this.error.set(null);
    this.confirmDelete.set(false);
    this.payment.set(null);
    this.paymentError.set(null);

    this.api.getOrderById(id).subscribe({
      next: (ord) => {
        this.order.set(ord);
        this.loading.set(false);
        this.prefillPaymentForm(ord);
        this.loadOrderPayment(ord.id);
      },
      error: (err: ApiErrorNormalized) => {
        this.order.set(null);
        this.loading.set(false);
        this.error.set(err);
      },
    });
  }

  openEditModal(): void {
    this.editModalOpen.set(true);
  }

  closeEditModal(): void {
    this.editModalOpen.set(false);
  }

  onOrderUpdated(updated: CommandeResponse): void {
    this.order.set(updated);
    this.prefillPaymentForm(updated);
  }

  deleteOrCancelCurrentOrder(): void {
    const ord = this.order();
    if (!ord) return;
    this.confirmDelete.set(false);
    this.deleting.set(true);
    this.error.set(null);

    this.api.deleteOrder(ord.id).subscribe({
      next: (res) => {
        this.deleting.set(false);
        if (res.deleted) {
          void this.router.navigate(['/orders']);
        } else if (res.order) {
          this.order.set(res.order);
        }
      },
      error: (err: ApiErrorNormalized) => {
        this.deleting.set(false);
        this.error.set(err);
      },
    });
  }

  loadOrderPayment(commandeId: number): void {
    this.paymentLoading.set(true);
    this.paymentError.set(null);

    this.api.getPaymentByOrderId(commandeId).subscribe({
      next: (found) => {
        this.payment.set(found);
        this.paymentLoading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.paymentLoading.set(false);
        this.paymentError.set(err);
      },
    });
  }

  selectPaymentType(type: TypePaiement): void {
    this.paymentForm.controls.type.setValue(type);
  }

  submitOrderPayment(): void {
    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      return;
    }

    const raw = this.paymentForm.getRawValue();
    const payload: CreatePaiementRequest = {
      commandeId: Number(raw.commandeId),
      clientId: Number(raw.clientId),
      montant: Number(raw.montant),
      type: raw.type,
    };

    this.paymentSubmitting.set(true);
    this.paymentError.set(null);

    this.api.createPayment(payload).subscribe({
      next: (created) => {
        this.payment.set(created);
        this.paymentSubmitting.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.paymentSubmitting.set(false);
        this.paymentError.set(err);
      },
    });
  }

  advance(nextStatus: StatutCommande): void {
    const ord = this.order();
    if (!ord) return;
    const prev = ord.statut;
    this.updating.set(true);
    this.order.set({ ...ord, statut: nextStatus });

    this.api.updateOrderStatus(ord.id, nextStatus).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.updating.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.order.set({ ...ord, statut: prev });
        this.error.set(err);
        this.updating.set(false);
      },
    });
  }

  private prefillPaymentForm(ord: CommandeResponse): void {
    const resolvedClientId =
      ord.clientId > 0
        ? ord.clientId
        : (this.auth.clientId() ?? this.api.userState()?.clientId ?? this.api.userState()?.id ?? 0);
    const defaultType: TypePaiement =
      ord.modePaiement === 'ESPECES' ? 'ESPECES' : 'EN_LIGNE_SIMULE';

    this.paymentForm.patchValue({
      commandeId: ord.id,
      clientId: resolvedClientId,
      montant: Number(ord.montantTotal.toFixed(2)),
      type: defaultType,
    });
  }
}
