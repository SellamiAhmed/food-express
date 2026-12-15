import { CurrencyPipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  ApiErrorNormalized,
  CommandeRequest,
  CommandeResponse,
  ModePaiement,
  ProduitDto,
  RestaurantDto,
} from '../../core/models/foodexpress.models';
import { AuthService } from '../../core/services/auth.service';
import { CartStore } from '../../core/services/cart.store';
import { FoodExpressApiService } from '../../core/services/foodexpress-api.service';
import { ErrorBannerComponent } from './error-banner.component';

@Component({
  selector: 'app-order-form-modal',
  standalone: true,
  imports: [ReactiveFormsModule, CurrencyPipe, ErrorBannerComponent],
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex justify-end bg-[#231B16]/35 backdrop-blur-[1px]"
        (click)="close()"
      >
        <aside
          class="flex h-full w-full max-w-xl flex-col border-l border-[#E4D9C8] bg-[#FFFDF9] overflow-y-auto"
          (click)="$event.stopPropagation()"
          aria-label="Order Form Drawer"
        >
          <div class="flex items-start justify-between gap-4 border-b border-[#E4D9C8] px-6 py-5">
            <div>
              <p class="text-xs font-medium text-[#C2522D]">
                {{ editingOrder() ? 'Modify Existing Order' : 'Create Order (POST /api/commandes)' }}
              </p>
              <h2 class="mt-1 font-display text-2xl font-semibold text-[#231B16]">
                @if (editingOrder(); as ord) {
                  Edit Order #{{ ord.id }}
                } @else {
                  New FoodExpress Order
                }
              </h2>
            </div>
            <button
              type="button"
              (click)="close()"
              class="rounded-lg border border-[#E4D9C8] px-3 py-1.5 text-xs font-medium text-[#6B5B4E] hover:bg-[#F3ECE1] hover:text-[#231B16] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div class="flex-1 space-y-5 p-6">
            @if (formError(); as err) {
              <app-error-banner
                [error]="err"
                [showRetry]="false"
                (dismiss)="formError.set(null)"
              />
            }

            <form [formGroup]="orderForm" (ngSubmit)="submit()" class="space-y-5">
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label for="ord-client" class="block text-xs font-semibold text-[#231B16]">
                    Client ID (clientId)
                  </label>
                  <input
                    id="ord-client"
                    type="number"
                    min="1"
                    formControlName="clientId"
                    class="mt-1.5 w-full rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-3 py-2 font-mono-tabular text-xs text-[#231B16] focus:border-[#C2522D] focus:outline-none"
                  />
                </div>

                <div>
                  <label for="ord-restaurant" class="block text-xs font-semibold text-[#231B16]">
                    Restaurant
                  </label>
                  <select
                    id="ord-restaurant"
                    formControlName="restaurantId"
                    (change)="onRestaurantChange()"
                    class="mt-1.5 w-full rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-3 py-2 text-xs text-[#231B16] focus:border-[#C2522D] focus:outline-none disabled:opacity-60"
                  >
                    <option [ngValue]="0" disabled>Select a restaurant…</option>
                    @for (rest of restaurants(); track rest.id) {
                      <option [ngValue]="rest.id">
                        {{ rest.nom }} (#{{ rest.id }})
                      </option>
                    }
                  </select>
                </div>
              </div>

              <div>
                <label for="ord-address" class="block text-xs font-semibold text-[#231B16]">
                  Delivery Address (adresseLivraison)
                </label>
                <input
                  id="ord-address"
                  type="text"
                  formControlName="adresseLivraison"
                  placeholder="24 Rue des Martyrs, 75009 Paris"
                  class="mt-1.5 w-full rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#231B16] focus:border-[#C2522D] focus:outline-none"
                />
                @if (
                  orderForm.controls.adresseLivraison.invalid &&
                  orderForm.controls.adresseLivraison.touched
                ) {
                  <p class="mt-1 text-xs text-[#B42318]">
                    Delivery address is required (minimum 5 characters).
                  </p>
                }
              </div>

              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <span class="block text-xs font-semibold text-[#231B16]">
                    Payment Method (modePaiement)
                  </span>
                  <div class="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      (click)="setPaymentMethod('CARTE')"
                      class="rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
                      [class]="
                        orderForm.controls.modePaiement.value === 'CARTE'
                          ? 'border-[#C2522D] bg-[#FAEDE8] text-[#231B16]'
                          : 'border-[#E4D9C8] bg-[#FAF7F2] text-[#6B5B4E]'
                      "
                    >
                      CARTE
                    </button>
                    <button
                      type="button"
                      (click)="setPaymentMethod('ESPECES')"
                      class="rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
                      [class]="
                        orderForm.controls.modePaiement.value === 'ESPECES'
                          ? 'border-[#C2522D] bg-[#FAEDE8] text-[#231B16]'
                          : 'border-[#E4D9C8] bg-[#FAF7F2] text-[#6B5B4E]'
                      "
                    >
                      ESPECES
                    </button>
                  </div>
                </div>

                <div>
                  <label for="ord-notes" class="block text-xs font-semibold text-[#231B16]">
                    Order Notes (optional)
                  </label>
                  <input
                    id="ord-notes"
                    type="text"
                    formControlName="notes"
                    placeholder="Gate code, cutlery, allergies…"
                    class="mt-1.5 w-full rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-3 py-2 text-xs text-[#231B16] focus:border-[#C2522D] focus:outline-none"
                  />
                </div>
              </div>

              <!-- Current Order Line Items -->
              <section class="space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-semibold text-[#231B16]">
                    Order Lines ({{ lignesArray.length }})
                  </h3>
                  @if (!editingOrder() && cart.items().length > 0) {
                    <button
                      type="button"
                      (click)="importFromCart()"
                      class="text-xs font-medium text-[#C2522D] hover:underline cursor-pointer"
                    >
                      Import Current Bag ({{ cart.totalCount() }})
                    </button>
                  }
                </div>

                @if (lignesArray.length === 0) {
                  <div class="rounded-xl border border-dashed border-[#D3C3AD] bg-[#FAF7F2] p-4 text-center text-xs text-[#6B5B4E]">
                    Select a restaurant above and add one or more menu products below.
                  </div>
                } @else {
                  <ul class="divide-y divide-[#E4D9C8] rounded-xl border border-[#E4D9C8] bg-[#FAF7F2]">
                    @for (ctrl of lignesArray.controls; track $index) {
                      <li class="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <div class="min-w-0 flex-1">
                          <p class="truncate font-medium text-[#231B16]">
                            {{ ctrl.value['nomProduit'] || ('Product #' + ctrl.value['produitId']) }}
                          </p>
                          <p class="font-mono-tabular text-[#6B5B4E]">
                            {{ ctrl.value['prixUnitaire'] | currency : 'EUR' : 'symbol' : '1.2-2' }} each
                          </p>
                        </div>

                        <div class="flex items-center gap-2 shrink-0">
                          <div class="inline-flex items-center rounded-lg border border-[#E4D9C8] bg-[#FFFDF9]">
                            <button
                              type="button"
                              (click)="adjustLineQuantity($index, -1)"
                              class="px-2.5 py-1 font-semibold text-[#231B16] hover:bg-[#F3ECE1] cursor-pointer"
                            >
                              −
                            </button>
                            <span class="px-2 font-mono-tabular font-semibold text-[#231B16]">
                              {{ ctrl.value['quantite'] }}
                            </span>
                            <button
                              type="button"
                              (click)="adjustLineQuantity($index, 1)"
                              class="px-2.5 py-1 font-semibold text-[#231B16] hover:bg-[#F3ECE1] cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                          <button
                            type="button"
                            (click)="removeLine($index)"
                            class="text-[#B42318] hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    }
                  </ul>
                }
              </section>

              <!-- Menu Product Picker for Selected Restaurant -->
              @if (orderForm.controls.restaurantId.value > 0) {
                <section class="space-y-2.5">
                  <div class="flex items-center justify-between">
                    <h3 class="text-xs font-semibold text-[#6B5B4E]">
                      Add Menu Products
                    </h3>
                    @if (loadingProducts()) {
                      <span class="text-[11px] text-[#6B5B4E]">Loading menu…</span>
                    }
                  </div>

                  @if (!loadingProducts() && menuProducts().length === 0) {
                    <p class="rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-3 py-2 text-xs text-[#6B5B4E]">
                      No menu products found for this restaurant.
                    </p>
                  } @else {
                    <div class="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      @for (prod of menuProducts(); track prod.id) {
                        <div class="flex items-center justify-between gap-3 rounded-lg border border-[#E4D9C8] bg-[#FFFDF9] px-3 py-2 text-xs">
                          <div class="min-w-0 flex-1">
                            <p class="truncate font-medium text-[#231B16]">
                              {{ prod.nom }}
                              @if (!prod.disponibilite) {
                                <span class="text-[#B42318]">(Unavailable)</span>
                              }
                            </p>
                            <p class="font-mono-tabular text-[#6B5B4E]">
                              {{ prod.prix | currency : 'EUR' : 'symbol' : '1.2-2' }} · {{ prod.categorie }}
                            </p>
                          </div>
                          <button
                            type="button"
                            [disabled]="!prod.disponibilite"
                            (click)="addProductLine(prod)"
                            class="rounded-md border border-[#C2522D] bg-[#FAEDE8] px-2.5 py-1 font-medium text-[#A64120] hover:bg-[#F3D8CE] disabled:opacity-45 cursor-pointer shrink-0"
                          >
                            + Add
                          </button>
                        </div>
                      }
                    </div>
                  }
                </section>
              }

              <!-- Totals Preview -->
              <div class="space-y-1.5 rounded-xl border border-[#E4D9C8] bg-[#FAF7F2] p-4 text-xs">
                <div class="flex justify-between text-[#6B5B4E]">
                  <span>Items subtotal</span>
                  <span class="font-mono-tabular">
                    {{ computedSubtotal() | currency : 'EUR' : 'symbol' : '1.2-2' }}
                  </span>
                </div>
                <div class="flex justify-between text-[#6B5B4E]">
                  <span>Delivery fee</span>
                  <span class="font-mono-tabular">
                    {{ selectedDeliveryFee() | currency : 'EUR' : 'symbol' : '1.2-2' }}
                  </span>
                </div>
                <div class="flex justify-between border-t border-[#E4D9C8] pt-2 text-sm font-semibold text-[#231B16]">
                  <span>Total (montantTotal)</span>
                  <span class="font-mono-tabular">
                    {{ computedTotal() | currency : 'EUR' : 'symbol' : '1.2-2' }}
                  </span>
                </div>
              </div>

              <div class="flex items-center justify-end gap-3 border-t border-[#E4D9C8] pt-4">
                <button
                  type="button"
                  (click)="close()"
                  class="rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-4 py-2.5 text-xs font-medium text-[#231B16] hover:bg-[#F3ECE1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="submitting() || orderForm.invalid || lignesArray.length === 0"
                  class="rounded-lg bg-[#C2522D] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#A64120] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  @if (submitting()) {
                    Saving Order…
                  } @else if (editingOrder()) {
                    Save Order Changes
                  } @else {
                    Create Order · {{ computedTotal() | currency : 'EUR' : 'symbol' : '1.2-2' }}
                  }
                </button>
              </div>
            </form>
          </div>
        </aside>
      </div>
    }
  `,
})
export class OrderFormModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(FoodExpressApiService);
  private readonly auth = inject(AuthService);
  readonly cart = inject(CartStore);

  readonly open = input<boolean>(false);
  readonly editingOrder = input<CommandeResponse | null>(null);
  readonly closed = output<void>();
  readonly saved = output<CommandeResponse>();

  readonly restaurants = signal<RestaurantDto[]>([]);
  readonly menuProducts = signal<ProduitDto[]>([]);
  readonly loadingProducts = signal(false);
  readonly submitting = signal(false);
  readonly formError = signal<ApiErrorNormalized | null>(null);
  readonly linesRevision = signal(0);

  readonly orderForm = this.fb.nonNullable.group({
    clientId: [0, [Validators.required, Validators.min(1)]],
    restaurantId: [0, [Validators.required, Validators.min(1)]],
    adresseLivraison: ['', [Validators.required, Validators.minLength(5)]],
    modePaiement: ['CARTE' as ModePaiement, [Validators.required]],
    notes: [''],
    lignes: this.fb.array<FormGroup>([], [Validators.required, Validators.minLength(1)]),
  });

  get lignesArray(): FormArray<FormGroup> {
    return this.orderForm.controls.lignes;
  }

  readonly computedSubtotal = computed(() => {
    this.linesRevision();
    return this.lignesArray.controls.reduce((sum, ctrl) => {
      const qty = Number(ctrl.value['quantite'] ?? 0);
      const price = Number(ctrl.value['prixUnitaire'] ?? 0);
      return sum + qty * price;
    }, 0);
  });

  readonly selectedDeliveryFee = computed(() => {
    this.linesRevision();
    const restId = this.orderForm.controls.restaurantId.value;
    const matched = this.restaurants().find((r) => r.id === Number(restId));
    return matched ? matched.fraisLivraison : 0;
  });

  readonly computedTotal = computed(() =>
    Number((this.computedSubtotal() + this.selectedDeliveryFee()).toFixed(2))
  );

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const targetOrder = this.editingOrder();
      if (!isOpen) return;

      this.formError.set(null);
      this.ensureRestaurantsLoaded();

      if (targetOrder) {
        this.orderForm.controls.restaurantId.disable({ emitEvent: false });
        this.orderForm.patchValue(
          {
            clientId: targetOrder.clientId,
            restaurantId: targetOrder.restaurantId,
            adresseLivraison: targetOrder.adresseLivraison,
            modePaiement: targetOrder.modePaiement,
            notes: targetOrder.notes ?? '',
          },
          { emitEvent: false }
        );
        this.lignesArray.clear({ emitEvent: false });
        for (const line of targetOrder.lignes) {
          this.pushLine(
            line.produitId,
            line.nomProduit,
            line.prixUnitaire,
            line.quantite
          );
        }
        this.linesRevision.update((n) => n + 1);
        this.loadProductsForRestaurant(targetOrder.restaurantId);
      } else {
        this.orderForm.controls.restaurantId.enable({ emitEvent: false });
        const user = this.api.userState();
        const clientId = this.auth.clientId() ?? user?.clientId ?? user?.id ?? 0;
        const defaultAddress =
          this.cart.selectedAddress() || user?.adresse || user?.adresses?.[0] || '';
        const cartRestaurantId = this.cart.activeRestaurant()?.id ?? 0;

        this.orderForm.patchValue(
          {
            clientId,
            restaurantId: cartRestaurantId,
            adresseLivraison: defaultAddress,
            modePaiement: 'CARTE',
            notes: '',
          },
          { emitEvent: false }
        );
        this.lignesArray.clear({ emitEvent: false });
        if (cartRestaurantId > 0) {
          for (const item of this.cart.items()) {
            this.pushLine(
              item.produit.id,
              item.produit.nom,
              item.produit.prix,
              item.quantite
            );
          }
          this.loadProductsForRestaurant(cartRestaurantId);
        } else {
          this.menuProducts.set([]);
        }
        this.linesRevision.update((n) => n + 1);
      }
      this.orderForm.updateValueAndValidity({ emitEvent: false });
    });
  }

  onRestaurantChange(): void {
    const restId = Number(this.orderForm.controls.restaurantId.value);
    this.lignesArray.clear();
    this.linesRevision.update((n) => n + 1);
    if (restId > 0) {
      this.loadProductsForRestaurant(restId);
    } else {
      this.menuProducts.set([]);
    }
  }

  importFromCart(): void {
    const rest = this.cart.activeRestaurant();
    if (!rest) return;
    this.orderForm.controls.restaurantId.setValue(rest.id);
    this.lignesArray.clear();
    for (const item of this.cart.items()) {
      this.pushLine(item.produit.id, item.produit.nom, item.produit.prix, item.quantite);
    }
    this.linesRevision.update((n) => n + 1);
    this.loadProductsForRestaurant(rest.id);
  }

  setPaymentMethod(method: ModePaiement): void {
    this.orderForm.controls.modePaiement.setValue(method);
  }

  addProductLine(prod: ProduitDto): void {
    const existing = this.lignesArray.controls.find(
      (ctrl) => Number(ctrl.value['produitId']) === prod.id
    );
    if (existing) {
      const nextQty = Number(existing.value['quantite'] ?? 1) + 1;
      existing.patchValue({ quantite: nextQty });
    } else {
      this.pushLine(prod.id, prod.nom, prod.prix, 1);
    }
    this.linesRevision.update((n) => n + 1);
  }

  adjustLineQuantity(index: number, delta: number): void {
    const ctrl = this.lignesArray.at(index);
    if (!ctrl) return;
    const nextQty = Number(ctrl.value['quantite'] ?? 1) + delta;
    if (nextQty <= 0) {
      this.removeLine(index);
      return;
    }
    ctrl.patchValue({ quantite: nextQty });
    this.linesRevision.update((n) => n + 1);
  }

  removeLine(index: number): void {
    this.lignesArray.removeAt(index);
    this.linesRevision.update((n) => n + 1);
  }

  close(): void {
    this.formError.set(null);
    this.closed.emit();
  }

  submit(): void {
    if (this.orderForm.invalid || this.lignesArray.length === 0) {
      this.orderForm.markAllAsTouched();
      return;
    }

    const raw = this.orderForm.getRawValue();
    const trimmedNotes = raw.notes.trim();
    const payload: CommandeRequest = {
      clientId: Number(raw.clientId),
      restaurantId: Number(raw.restaurantId),
      adresseLivraison: raw.adresseLivraison.trim(),
      modePaiement: raw.modePaiement,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      montantTotal: this.computedTotal(),
      lignes: raw.lignes.map((l) => ({
        produitId: Number(l['produitId']),
        quantite: Number(l['quantite']),
        nomProduit: typeof l['nomProduit'] === 'string' ? l['nomProduit'] : undefined,
        prixUnitaire: typeof l['prixUnitaire'] === 'number' ? l['prixUnitaire'] : undefined,
      })),
    };

    this.submitting.set(true);
    this.formError.set(null);
    const existing = this.editingOrder();

    const req$ = existing
      ? this.api.updateOrder(existing.id, payload)
      : this.api.createOrder(payload);

    req$.subscribe({
      next: (savedOrder) => {
        this.submitting.set(false);
        this.saved.emit(savedOrder);
        this.close();
      },
      error: (err: ApiErrorNormalized) => {
        this.submitting.set(false);
        this.formError.set(err);
      },
    });
  }

  private ensureRestaurantsLoaded(): void {
    const cached = this.api.restaurantsState();
    if (cached.length > 0) {
      this.restaurants.set(cached);
      return;
    }
    this.api.getRestaurants().subscribe({
      next: (list) => this.restaurants.set(list),
    });
  }

  private loadProductsForRestaurant(restaurantId: number): void {
    this.loadingProducts.set(true);
    this.api.getProductsByRestaurant(restaurantId).subscribe({
      next: (list) => {
        this.menuProducts.set(list);
        this.loadingProducts.set(false);
      },
      error: () => {
        this.loadingProducts.set(false);
      },
    });
  }

  private pushLine(
    produitId: number,
    nomProduit: string,
    prixUnitaire: number,
    quantite: number
  ): void {
    this.lignesArray.push(
      this.fb.nonNullable.group({
        produitId: [produitId, [Validators.required, Validators.min(1)]],
        nomProduit: [nomProduit],
        prixUnitaire: [prixUnitaire],
        quantite: [quantite, [Validators.required, Validators.min(1)]],
      })
    );
  }
}
