import { DatePipe } from "@angular/common";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import {
  ApiErrorNormalized,
  CourierSummary,
  LivraisonDto,
  StatutLivraison,
} from "../../core/models/foodexpress.models";
import { AuthService } from "../../core/services/auth.service";
import { FoodExpressApiService } from "../../core/services/foodexpress-api.service";
import { SessionStore } from "../../core/services/session.store";
import { ErrorBannerComponent } from "../../shared/components/error-banner.component";
import { LifecycleTrackerComponent } from "../../shared/components/lifecycle-tracker.component";
import { StatusBadgeComponent } from "../../shared/components/status-badge.component";

type DeliveryTab = "ALL" | StatutLivraison;

@Component({
  selector: "app-deliveries",
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    DatePipe,
    StatusBadgeComponent,
    LifecycleTrackerComponent,
    ErrorBannerComponent,
  ],
  templateUrl: "./deliveries.component.html",
  styleUrl: "./deliveries.component.css",
})
export class DeliveriesComponent implements OnInit {
  private readonly api = inject(FoodExpressApiService);
  readonly auth = inject(AuthService);
  readonly session = inject(SessionStore);

  readonly couriers = signal<CourierSummary[]>([]);
  readonly deliveries = signal<LivraisonDto[]>([]);
  readonly myOrderIds = signal<Set<number>>(new Set());
  readonly newOrderIdInput = signal("");
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly updatingId = signal<number | null>(null);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly activeTab = signal<DeliveryTab>("ALL");
  readonly searchQuery = signal("");

  readonly isCustomerView = computed(
    () =>
      this.auth.activeRole() === "CUSTOMER" &&
      !this.auth.canDispatchDeliveries(),
  );

  readonly scopedDeliveries = computed(() => {
    const list = this.deliveries();
    if (!this.isCustomerView()) return list;

    const allowedOrderIds = this.myOrderIds();
    const currentClientId = this.auth.clientId();

    return list.filter((d) => {
      const deliveryClientId = (d as LivraisonDto & { clientId?: number })
        .clientId;
      if (typeof deliveryClientId === "number" && currentClientId) {
        return deliveryClientId === currentClientId;
      }
      return allowedOrderIds.has(d.commandeId);
    });
  });

  readonly tabs: { value: DeliveryTab; label: string }[] = [
    { value: "ALL", label: "All" },
    { value: "EN_ATTENTE", label: "EN_ATTENTE" },
    { value: "ASSIGNEE", label: "ASSIGNEE" },
    { value: "EN_COURS", label: "EN_COURS" },
    { value: "LIVREE", label: "LIVREE" },
    { value: "ANNULEE", label: "ANNULEE" },
  ];

  readonly availableCourierCount = computed(
    () => this.couriers().filter((c) => c.disponible).length,
  );

  readonly filteredDeliveries = computed(() => {
    const tab = this.activeTab();
    const q = this.searchQuery().trim().toLowerCase();
    return this.scopedDeliveries().filter((d) => {
      if (tab !== "ALL" && d.statut !== tab) return false;
      if (!q) return true;
      return (
        String(d.id).includes(q) ||
        String(d.commandeId).includes(q) ||
        String(d.livreur?.id ?? "").includes(q) ||
        (d.livreur?.typeVehicule ?? "").toLowerCase().includes(q)
      );
    });
  });

  readonly inspectedDelivery = computed(() => {
    const id = this.session.inspectedDeliveryId();
    if (!id) return null;
    return this.scopedDeliveries().find((d) => d.id === id) ?? null;
  });

  ngOnInit(): void {
    this.loadCouriers();
    this.loadMyOrders();
    this.loadDeliveries();
  }

  loadCouriers(): void {
    this.api.getCouriers().subscribe({
      next: (list) => this.couriers.set(list),
    });
  }

  loadMyOrders(): void {
    if (!this.isCustomerView()) {
      this.myOrderIds.set(new Set());
      return;
    }

    this.api.getOrders().subscribe({
      next: (orders) => {
        const list = Array.isArray(orders) ? orders : [];
        const currentClientId = this.auth.clientId();
        const ids = new Set<number>(
          list
            .filter((o) => {
              const orderClientId = (o as { clientId?: number }).clientId;
              return currentClientId && typeof orderClientId === "number"
                ? orderClientId === currentClientId
                : true;
            })
            .map((o) => Number((o as { id?: number }).id))
            .filter((id) => Number.isFinite(id) && id > 0),
        );
        this.myOrderIds.set(ids);
      },
      error: () => {
        this.myOrderIds.set(new Set());
      },
    });
  }

  loadDeliveries(): void {
    this.loading.set(true);
    this.error.set(null);
    this.loadMyOrders();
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

  dispatchOrder(): void {
    const raw = String(this.newOrderIdInput() ?? "").trim();
    const orderId = Number(raw);
    if (!raw || !Number.isFinite(orderId) || orderId <= 0) return;

    this.creating.set(true);
    this.error.set(null);

    this.api.createDeliveryForOrder(orderId).subscribe({
      next: (created) => {
        this.deliveries.update((list) => [created, ...list]);
        this.newOrderIdInput.set("");
        this.creating.set(false);
        this.loadCouriers();
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.creating.set(false);
      },
    });
  }

  startDelivery(delivery: LivraisonDto): void {
    this.updatingId.set(delivery.id);
    this.error.set(null);

    this.api.startDelivery(delivery.id).subscribe({
      next: (updated) => {
        this.deliveries.update((list) =>
          list.map((d) => (d.id === delivery.id ? updated : d)),
        );
        this.updatingId.set(null);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.updatingId.set(null);
      },
    });
  }

  completeDelivery(delivery: LivraisonDto): void {
    this.updatingId.set(delivery.id);
    this.error.set(null);

    this.api.completeDelivery(delivery.id).subscribe({
      next: (updated) => {
        this.deliveries.update((list) =>
          list.map((d) => (d.id === delivery.id ? updated : d)),
        );
        this.updatingId.set(null);
        this.loadCouriers();
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.updatingId.set(null);
      },
    });
  }
}
