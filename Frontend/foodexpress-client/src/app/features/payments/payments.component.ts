import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ApiErrorNormalized,
  CreatePaiementRequest,
  PaiementResponse,
  StatutPaiement,
  TypePaiement,
  UpdatePaiementRequest,
} from '../../core/models/foodexpress.models';
import { AuthService } from '../../core/services/auth.service';
import { FoodExpressApiService } from '../../core/services/foodexpress-api.service';
import { ErrorBannerComponent } from '../../shared/components/error-banner.component';
import { LifecycleTrackerComponent } from '../../shared/components/lifecycle-tracker.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

type PaymentTab = 'ALL' | StatutPaiement;

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    ReactiveFormsModule,
    CurrencyPipe,
    DatePipe,
    StatusBadgeComponent,
    LifecycleTrackerComponent,
    ErrorBannerComponent,
  ],
  templateUrl: './payments.component.html',
  styleUrl: './payments.component.css',
})
export class PaymentsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  readonly api = inject(FoodExpressApiService);

  readonly payments = signal<PaiementResponse[]>([]);
  readonly loading = signal(true);
  readonly lookupLoading = signal(false);
  readonly lookupNotice = signal<string | null>(null);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly activeTab = signal<PaymentTab>('ALL');
  readonly searchQuery = signal('');

  readonly showCreatePanel = signal(false);
  readonly creatingPayment = signal(false);
  readonly createError = signal<ApiErrorNormalized | null>(null);

  readonly editingPayment = signal<PaiementResponse | null>(null);
  readonly updatingPayment = signal(false);
  readonly editError = signal<ApiErrorNormalized | null>(null);

  readonly confirmDeleteId = signal<string | number | null>(null);
  readonly deletingId = signal<string | number | null>(null);

  readonly paymentTypes: TypePaiement[] = ['EN_LIGNE_SIMULE', 'CARTE', 'ESPECES'];
  readonly paymentStatuses: StatutPaiement[] = [
    'EN_ATTENTE',
    'ACCEPTE',
    'PAYE',
    'ECHOUE',
    'REMBOURSE',
  ];

  readonly createForm = this.fb.nonNullable.group({
    commandeId: [1, [Validators.required, Validators.min(1)]],
    clientId: [0, [Validators.required, Validators.min(1)]],
    montant: [25.0, [Validators.required, Validators.min(0.01)]],
    type: ['EN_LIGNE_SIMULE' as TypePaiement, [Validators.required]],
  });

  readonly editForm = this.fb.nonNullable.group({
    commandeId: [1, [Validators.required, Validators.min(1)]],
    clientId: [1, [Validators.required, Validators.min(1)]],
    montant: [25.0, [Validators.required, Validators.min(0.01)]],
    type: ['EN_LIGNE_SIMULE' as TypePaiement, [Validators.required]],
    statut: ['EN_ATTENTE' as StatutPaiement, [Validators.required]],
  });

  readonly tabs: { value: PaymentTab; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'EN_ATTENTE', label: 'EN_ATTENTE' },
    { value: 'ACCEPTE', label: 'ACCEPTE' },
    { value: 'PAYE', label: 'PAYE' },
    { value: 'ECHOUE', label: 'ECHOUE' },
    { value: 'REMBOURSE', label: 'REMBOURSE' },
  ];

  readonly settledTotal = computed(() =>
    this.payments()
      .filter((p) => p.statut === 'ACCEPTE' || p.statut === 'PAYE')
      .reduce((sum, p) => sum + p.montant, 0)
  );

  readonly pendingTotal = computed(() =>
    this.payments()
      .filter((p) => p.statut === 'EN_ATTENTE')
      .reduce((sum, p) => sum + p.montant, 0)
  );

  readonly exceptionCount = computed(
    () =>
      this.payments().filter((p) => p.statut === 'ECHOUE' || p.statut === 'REMBOURSE').length
  );

  readonly numericSearchOrderId = computed(() => {
    const q = this.searchQuery().trim();
    if (!/^\d+$/.test(q)) return null;
    const num = Number(q);
    return Number.isFinite(num) && num > 0 ? num : null;
  });

  readonly filteredPayments = computed(() => {
    const tab = this.activeTab();
    const q = this.searchQuery().trim().toLowerCase();
    return this.payments().filter((p) => {
      if (tab !== 'ALL' && p.statut !== tab) return false;
      if (!q) return true;
      return (
        String(p.id).toLowerCase().includes(q) ||
        String(p.commandeId).includes(q) ||
        String(p.clientId).includes(q) ||
        (p.type ?? '').toLowerCase().includes(q)
      );
    });
  });

  ngOnInit(): void {
    const queryOrderId = Number(this.route.snapshot.queryParamMap.get('commandeId'));
    if (Number.isFinite(queryOrderId) && queryOrderId > 0) {
      this.searchQuery.set(String(queryOrderId));
      this.createForm.patchValue({ commandeId: queryOrderId });
    }
    this.prefillClientId();
    this.loadPayments();
  }

  loadPayments(): void {
    this.loading.set(true);
    this.error.set(null);
    this.lookupNotice.set(null);

    this.api.getPayments().subscribe({
      next: (list) => {
        this.payments.set(list);
        this.loading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  lookupOrderPayment(): void {
    const orderId = this.numericSearchOrderId();
    if (!orderId) return;

    this.lookupLoading.set(true);
    this.error.set(null);
    this.lookupNotice.set(null);

    this.api.getPaymentByOrderId(orderId).subscribe({
      next: (found) => {
        this.lookupLoading.set(false);
        if (!found) {
          this.lookupNotice.set(
            `No payment recorded yet for Order #${orderId} (GET /api/paiements/commande/${orderId} returned 404).`
          );
          return;
        }

        this.payments.update((list) => {
          const exists = list.some((p) => p.commandeId === found.commandeId);
          return exists
            ? list.map((p) => (p.commandeId === found.commandeId ? found : p))
            : [found, ...list];
        });
        this.lookupNotice.set(
          `Found Payment #${found.id} (${found.statut}) for Order #${found.commandeId}.`
        );
      },
      error: (err: ApiErrorNormalized) => {
        this.lookupLoading.set(false);
        this.error.set(err);
      },
    });
  }

  toggleCreatePanel(): void {
    const next = !this.showCreatePanel();
    this.showCreatePanel.set(next);
    this.createError.set(null);
    if (next) {
      this.prefillClientId();
    }
  }

  submitCreatePayment(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const raw = this.createForm.getRawValue();
    const payload: CreatePaiementRequest = {
      commandeId: Number(raw.commandeId),
      clientId: Number(raw.clientId),
      montant: Number(raw.montant),
      type: raw.type,
    };

    this.creatingPayment.set(true);
    this.createError.set(null);

    this.api.createPayment(payload).subscribe({
      next: (created) => {
        this.creatingPayment.set(false);
        this.payments.update((list) => {
          const rest = list.filter((p) => p.commandeId !== created.commandeId);
          return [created, ...rest];
        });
        this.showCreatePanel.set(false);
        this.lookupNotice.set(
          `Payment #${created.id} recorded for Order #${created.commandeId} (${created.statut}).`
        );
      },
      error: (err: ApiErrorNormalized) => {
        this.creatingPayment.set(false);
        this.createError.set(err);
      },
    });
  }

  openEditPayment(payment: PaiementResponse): void {
    this.editError.set(null);
    this.confirmDeleteId.set(null);
    const rawType = (payment.type || payment.modePaiement || 'EN_LIGNE_SIMULE').toUpperCase();
    const normalizedType: TypePaiement = this.paymentTypes.includes(rawType as TypePaiement)
      ? (rawType as TypePaiement)
      : 'EN_LIGNE_SIMULE';

    this.editForm.setValue({
      commandeId: payment.commandeId,
      clientId: payment.clientId || (this.auth.clientId() ?? 1),
      montant: Number(payment.montant.toFixed(2)),
      type: normalizedType,
      statut: payment.statut,
    });
    this.editingPayment.set(payment);
  }

  closeEditPayment(): void {
    this.editingPayment.set(null);
    this.editError.set(null);
  }

  submitEditPayment(): void {
    const target = this.editingPayment();
    if (!target) return;
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const raw = this.editForm.getRawValue();
    const payload: UpdatePaiementRequest = {
      commandeId: Number(raw.commandeId),
      clientId: Number(raw.clientId),
      montant: Number(raw.montant),
      type: raw.type,
      statut: raw.statut,
    };

    this.updatingPayment.set(true);
    this.editError.set(null);

    this.api.updatePayment(target.id, payload).subscribe({
      next: (updated) => {
        this.updatingPayment.set(false);
        this.payments.update((list) =>
          list.map((p) => (String(p.id) === String(target.id) ? updated : p))
        );
        this.editingPayment.set(null);
        this.lookupNotice.set(
          `Payment #${updated.id} updated (${updated.statut} · €${updated.montant.toFixed(2)}).`
        );
        this.api.getPayments().subscribe({
          next: (fresh) => {
            if (fresh.length > 0) {
              this.payments.set(fresh);
            }
          },
          error: () => {
            // Keep locally updated payment when ledger refresh fails silently
          },
        });
      },
      error: (err: ApiErrorNormalized) => {
        this.updatingPayment.set(false);
        this.editError.set(err);
      },
    });
  }

  deletePayment(payment: PaiementResponse): void {
    this.confirmDeleteId.set(null);
    this.deletingId.set(payment.id);
    this.error.set(null);

    this.api.deletePayment(payment.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.payments.update((list) =>
          list.filter((p) => String(p.id) !== String(payment.id))
        );
        this.lookupNotice.set(
          `Payment #${payment.id} (Order #${payment.commandeId}) removed from ledger.`
        );
      },
      error: (err: ApiErrorNormalized) => {
        this.deletingId.set(null);
        this.error.set(err);
      },
    });
  }

  explainState(p: PaiementResponse): string {
    const typeLabel = p.type || p.modePaiement || 'EN_LIGNE_SIMULE';
    switch (p.statut) {
      case 'ACCEPTE':
      case 'PAYE':
        return typeLabel === 'ESPECES'
          ? 'Cash collected on delivery and reconciled'
          : `Authorized & settled (${typeLabel})`;
      case 'EN_ATTENTE':
        return typeLabel === 'ESPECES'
          ? 'Cash-on-delivery (ESPECES) awaiting courier handoff'
          : 'Awaiting payment gateway confirmation';
      case 'ECHOUE':
        return 'Authorization failed — retry settlement or switch method';
      case 'REMBOURSE':
        return 'Full amount refunded following cancellation';
    }
  }

  private prefillClientId(): void {
    const resolved =
      this.auth.clientId() ?? this.api.userState()?.clientId ?? this.api.userState()?.id ?? 0;
    if (resolved > 0) {
      this.createForm.patchValue({ clientId: resolved });
    }
  }
}
