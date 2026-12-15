import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CartItem, ProduitDto, RestaurantDto } from '../models/foodexpress.models';
import { ToastService } from './toast.service';

const CART_STORAGE_KEY = 'foodexpress_cart_v1';

interface PersistedCart {
  activeRestaurant: RestaurantDto | null;
  items: CartItem[];
  selectedAddress: string;
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly toast = inject(ToastService);

  readonly activeRestaurant = signal<RestaurantDto | null>(null);
  readonly items = signal<CartItem[]>([]);
  readonly selectedAddress = signal<string>('');
  readonly pendingSwitch = signal<{ restaurant: RestaurantDto; produit: ProduitDto } | null>(null);

  readonly totalCount = computed(() =>
    this.items().reduce((acc, item) => acc + item.quantite, 0)
  );

  readonly subtotal = computed(() =>
    this.items().reduce((acc, item) => acc + item.produit.prix * item.quantite, 0)
  );

  readonly deliveryFee = computed(() => {
    if (this.items().length === 0) return 0;
    return this.activeRestaurant()?.fraisLivraison ?? 2.5;
  });

  readonly grandTotal = computed(() => this.subtotal() + this.deliveryFee());

  constructor() {
    this.hydrate();
    effect(() => {
      const state: PersistedCart = {
        activeRestaurant: this.activeRestaurant(),
        items: this.items(),
        selectedAddress: this.selectedAddress(),
      };
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage errors
      }
    });
  }

  addItem(restaurant: RestaurantDto, produit: ProduitDto): { ok: boolean; reason?: string } {
    if (!restaurant.ouvert) {
      const msg = `${restaurant.nom} is currently closed for new orders.`;
      this.toast.warning('Restaurant Closed', msg);
      return { ok: false, reason: msg };
    }

    if (!produit.disponibilite) {
      const msg = `${produit.nom} is currently unavailable (disponibilite = false).`;
      this.toast.error('422 · Product Unavailable', msg);
      return { ok: false, reason: msg };
    }

    const currentRest = this.activeRestaurant();
    if (currentRest && currentRest.id !== restaurant.id && this.items().length > 0) {
      this.pendingSwitch.set({ restaurant, produit });
      return { ok: false, reason: 'SWITCH_CONFIRMATION_REQUIRED' };
    }

    this.commitAdd(restaurant, produit);
    return { ok: true };
  }

  confirmRestaurantSwitch(): void {
    const pending = this.pendingSwitch();
    if (!pending) return;
    this.items.set([]);
    this.activeRestaurant.set(null);
    this.pendingSwitch.set(null);
    this.commitAdd(pending.restaurant, pending.produit);
  }

  cancelRestaurantSwitch(): void {
    this.pendingSwitch.set(null);
  }

  updateQuantity(produitId: number, quantite: number): void {
    if (quantite <= 0) {
      this.removeItem(produitId);
      return;
    }
    this.items.update((list) =>
      list.map((item) =>
        item.produit.id === produitId ? { ...item, quantite } : item
      )
    );
  }

  removeItem(produitId: number): void {
    this.items.update((list) => list.filter((item) => item.produit.id !== produitId));
    if (this.items().length === 0) {
      this.activeRestaurant.set(null);
    }
  }

  clear(): void {
    this.items.set([]);
    this.activeRestaurant.set(null);
  }

  setSelectedAddress(address: string): void {
    this.selectedAddress.set(address);
  }

  quantityForProduct(produitId: number): number {
    return this.items().find((i) => i.produit.id === produitId)?.quantite ?? 0;
  }

  private commitAdd(restaurant: RestaurantDto, produit: ProduitDto): void {
    this.activeRestaurant.set(restaurant);
    const existing = this.items().find((i) => i.produit.id === produit.id);
    if (existing) {
      this.items.update((list) =>
        list.map((i) =>
          i.produit.id === produit.id ? { ...i, quantite: i.quantite + 1 } : i
        )
      );
    } else {
      this.items.update((list) => [...list, { produit, quantite: 1 }]);
    }
    this.toast.success('Added to bag', `${produit.nom} · ${restaurant.nom}`);
  }

  private hydrate(): void {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedCart>;
      if (parsed.activeRestaurant) this.activeRestaurant.set(parsed.activeRestaurant);
      if (Array.isArray(parsed.items)) this.items.set(parsed.items);
      if (typeof parsed.selectedAddress === 'string' && parsed.selectedAddress.trim()) {
        this.selectedAddress.set(parsed.selectedAddress);
      }
    } catch {
      // Ignore corrupt cart storage
    }
  }
}
