import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ApiErrorNormalized,
  CourierSummary,
  LivraisonDto,
  StatutLivraison,
} from '../../core/models/foodexpress.models';
import { AuthService } from '../../core/services/auth.service';
import { FoodExpressApiService } from '../../core/services/foodexpress-api.service';
import { SessionStore } from '../../core/services/session.store';
import { ErrorBannerComponent } from '../../shared/components/error-banner.component';
import { LifecycleTrackerComponent } from '../../shared/components/lifecycle-tracker.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

type DeliveryTab = 'ALL' | StatutLivraison;

@Component({
  selector: 'app-deliveries',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    DatePipe,
    StatusBadgeComponent,
    LifecycleTrackerComponent,
    ErrorBannerComponent,
  ],
  templateUrl: './deliveries.component.html',
  styleUrl: './deliveries.component.css',
})
export class DeliveriesComponent implements OnInit {
  private readonly api = inject(FoodExpressApiService);
  readonly auth = inject(AuthService);
  readonly session = inject(SessionStore);

  readonly couriers = signal<CourierSummary[]>([]);
  readonly deliveries = signal<LivraisonDto[]>([]);
  readonly manualCourierId = signal<Record<number, string>>({});
  readonly loading = signal(true);
  readonly updatingId = signal<number | null>(null);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly activeTab = signal<DeliveryTab>('ALL');
  readonly searchQuery = signal('');

  readonly tabs: { value: DeliveryTab; label: string }[] = [
    { value: 'ALL', label: 'All' },
    { value: 'EN_ATTENTE', label: 'EN_ATTENTE' },
    { value: 'ASSIGNEE', label: 'ASSIGNEE' },
    { value: 'RECUPEREE', label: 'RECUPEREE' },
    { value: 'LIVREE', label: 'LIVREE' },
  ];

  readonly filteredDeliveries = computed(() => {
    const tab = this.activeTab();
    const q = this.searchQuery().trim().toLowerCase();
    return this.deliveries().filter((d) => {
      if (tab !== 'ALL' && d.statut !== tab) return false;
      if (!q) return true;
      return (
        String(d.id).includes(q) ||
        String(d.commandeId).includes(q) ||
        (d.adresseLivraison ?? '').toLowerCase().includes(q) ||
        (d.livreurNom?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  readonly inspectedDelivery = computed(() => {
    const id = this.session.inspectedDeliveryId();
    if (!id) return null;
    return this.deliveries().find((d) => d.id === id) ?? null;
  });

  ngOnInit(): void {
    this.loadCouriers();
    this.loadDeliveries();
  }

  loadCouriers(): void {
    this.api.getCouriers().subscribe({
      next: (list) => this.couriers.set(list),
    });
  }

  loadDeliveries(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getDeliveries().subscribe({
      next: (list) => {
        this.deliveries.set(list);
        this.loading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  setManualCourierInput(deliveryId: number, value: string): void {
    this.manualCourierId.update((map) => ({ ...map, [deliveryId]: value }));
  }

  assignCourier(delivery: LivraisonDto, courierId: number, explicitName?: string): void {
    const numericId = Number(courierId);
    if (!Number.isFinite(numericId) || numericId <= 0) return;

    const matched = this.couriers().find((c) => c.id === numericId);
    const courierName = explicitName ?? matched?.nom ?? `Courier #${numericId}`;
    this.updatingId.set(delivery.id);

    this.api.assignCourier(delivery.id, numericId, courierName).subscribe({
      next: (updated) => {
        this.deliveries.update((list) =>
          list.map((d) => (d.id === delivery.id ? updated : d))
        );
        this.updatingId.set(null);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.updatingId.set(null);
      },
    });
  }

  assignManualCourier(delivery: LivraisonDto): void {
    const raw = this.manualCourierId()[delivery.id] ?? '';
    const parsed = Number(raw.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    this.assignCourier(delivery, parsed);
  }

  advanceDelivery(delivery: LivraisonDto, next: StatutLivraison): void {
    this.updatingId.set(delivery.id);
    this.api.updateDeliveryStatus(delivery.id, next).subscribe({
      next: (updated) => {
        this.deliveries.update((list) =>
          list.map((d) => (d.id === delivery.id ? updated : d))
        );
        this.updatingId.set(null);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.updatingId.set(null);
      },
    });
  }
}
