import { CurrencyPipe, DatePipe } from "@angular/common";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import {
  ApiErrorNormalized,
  CommandeResponse,
  StatutCommande,
} from "../../core/models/foodexpress.models";
import { AuthService } from "../../core/services/auth.service";
import { FoodExpressApiService } from "../../core/services/foodexpress-api.service";
import { SessionStore } from "../../core/services/session.store";
import { ErrorBannerComponent } from "../../shared/components/error-banner.component";
import { LifecycleTrackerComponent } from "../../shared/components/lifecycle-tracker.component";
import { OrderFormModalComponent } from "../../shared/components/order-form-modal.component";
import { StatusBadgeComponent } from "../../shared/components/status-badge.component";
import { getOrderTransitions } from "./order-flow.helpers";

type OrderFilterTab = "ALL" | "ACTIVE" | StatutCommande;

@Component({
  selector: "app-orders-list",
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    CurrencyPipe,
    DatePipe,
    StatusBadgeComponent,
    LifecycleTrackerComponent,
    ErrorBannerComponent,
    OrderFormModalComponent,
  ],
  templateUrl: "./orders-list.component.html",
  styleUrl: "./orders-list.component.css",
})
export class OrdersListComponent implements OnInit {
  private readonly api = inject(FoodExpressApiService);
  readonly auth = inject(AuthService);
  readonly session = inject(SessionStore);

  readonly orders = signal<CommandeResponse[]>([]);
  readonly loading = signal(true);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly updatingOrderId = signal<number | null>(null);
  readonly deletingOrderId = signal<number | null>(null);
  readonly confirmDeleteOrderId = signal<number | null>(null);
  readonly activeTab = signal<OrderFilterTab>("ALL");
  readonly searchQuery = signal("");

  readonly orderModalOpen = signal(false);
  readonly editingOrder = signal<CommandeResponse | null>(null);

  readonly filterTabs: { value: OrderFilterTab; label: string }[] = [
    { value: "ALL", label: "All" },
    { value: "ACTIVE", label: "In Progress" },
    { value: "CREEE", label: "CREEE" },
    { value: "CONFIRMEE", label: "CONFIRMEE" },
    { value: "EN_PREPARATION", label: "EN_PREPARATION" },
    { value: "PRETE", label: "PRETE" },
    { value: "EN_LIVRAISON", label: "EN_LIVRAISON" },
    { value: "LIVREE", label: "LIVREE" },
    { value: "ANNULEE", label: "ANNULEE" },
  ];

  readonly filteredOrders = computed(() => {
    const tab = this.activeTab();
    const q = this.searchQuery().trim().toLowerCase();
    const allowClientIdSearch = this.session.isAdmin();

    return this.orders().filter((o) => {
      if (tab === "ACTIVE") {
        if (o.statut === "LIVREE" || o.statut === "ANNULEE") return false;
      } else if (tab !== "ALL" && o.statut !== tab) {
        return false;
      }

      if (!q) return true;
      return (
        String(o.id).includes(q) ||
        (allowClientIdSearch && String(o.clientId ?? "").includes(q)) ||
        (o.restaurantNom ?? "").toLowerCase().includes(q) ||
        (o.adresseLivraison ?? "").toLowerCase().includes(q)
      );
    });
  });

  readonly inspectedOrder = computed(() => {
    const id = this.session.inspectedOrderId();
    if (!id) return null;
    return this.orders().find((o) => o.id === id) ?? null;
  });

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getOrders().subscribe({
      next: (list) => {
        this.orders.set(list);
        this.loading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  isModifiable(order: CommandeResponse): boolean {
    if (order.statut !== "CREEE" && order.statut !== "CONFIRMEE") {
      return false;
    }
    if (this.session.isClient()) {
      const myId = this.session.resolvedClientId();
      return !myId || order.clientId === myId;
    }
    return true;
  }

  canDeleteOrCancel(order: CommandeResponse): boolean {
    if (order.statut === "LIVREE") {
      return false;
    }
    if (this.session.isClient()) {
      const myId = this.session.resolvedClientId();
      return !myId || order.clientId === myId;
    }
    return true;
  }

  openCreateOrderModal(): void {
    this.editingOrder.set(null);
    this.orderModalOpen.set(true);
  }

  openEditOrderModal(order: CommandeResponse): void {
    this.session.inspectOrder(null);
    this.editingOrder.set(order);
    this.orderModalOpen.set(true);
  }

  closeOrderModal(): void {
    this.orderModalOpen.set(false);
    this.editingOrder.set(null);
  }

  onOrderSaved(savedOrder: CommandeResponse): void {
    this.orders.update((list) => {
      const exists = list.some((o) => o.id === savedOrder.id);
      return exists
        ? list.map((o) => (o.id === savedOrder.id ? savedOrder : o))
        : [savedOrder, ...list];
    });
  }

  deleteOrCancelOrder(order: CommandeResponse): void {
    this.confirmDeleteOrderId.set(null);
    this.deletingOrderId.set(order.id);
    this.error.set(null);

    this.api.deleteOrder(order.id).subscribe({
      next: (res) => {
        this.deletingOrderId.set(null);
        if (res.deleted) {
          this.orders.update((list) => list.filter((o) => o.id !== order.id));
          if (this.session.inspectedOrderId() === order.id) {
            this.session.inspectOrder(null);
          }
        } else if (res.order) {
          this.orders.update((list) =>
            list.map((o) => (o.id === order.id ? res.order! : o)),
          );
        }
        this.loadOrders();
      },
      error: (err: ApiErrorNormalized) => {
        this.deletingOrderId.set(null);
        this.error.set(err);
      },
    });
  }

  transitionsFor(order: CommandeResponse) {
    return getOrderTransitions(order.statut, this.auth.activeRole());
  }

  advanceStatus(order: CommandeResponse, nextStatus: StatutCommande): void {
    const previous = order.statut;
    this.updatingOrderId.set(order.id);
    this.orders.update((list) =>
      list.map((o) => (o.id === order.id ? { ...o, statut: nextStatus } : o)),
    );

    this.api.updateOrderStatus(order.id, nextStatus).subscribe({
      next: (updated) => {
        this.orders.update((list) =>
          list.map((o) => (o.id === order.id ? updated : o)),
        );
        this.updatingOrderId.set(null);
      },
      error: (err: ApiErrorNormalized) => {
        this.orders.update((list) =>
          list.map((o) => (o.id === order.id ? { ...o, statut: previous } : o)),
        );
        this.error.set(err);
        this.updatingOrderId.set(null);
      },
    });
  }
}
