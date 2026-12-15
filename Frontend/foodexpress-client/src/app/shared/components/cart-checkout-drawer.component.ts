import { CurrencyPipe } from "@angular/common";
import { Component, effect, inject, signal } from "@angular/core";
import {
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { Router } from "@angular/router";
import {
  ApiErrorNormalized,
  CommandeRequest,
  ModePaiement,
} from "../../core/models/foodexpress.models";
import { AuthService } from "../../core/services/auth.service";
import { CartStore } from "../../core/services/cart.store";
import { FoodExpressApiService } from "../../core/services/foodexpress-api.service";
import { SessionStore } from "../../core/services/session.store";
import { ErrorBannerComponent } from "./error-banner.component";

@Component({
  selector: "app-cart-checkout-drawer",
  standalone: true,
  imports: [ReactiveFormsModule, CurrencyPipe, ErrorBannerComponent],
  template: `
    @if (session.cartDrawerOpen()) {
      <div
        class="fixed inset-0 z-50 flex justify-end bg-[#231B16]/35 backdrop-blur-[1px]"
        (click)="session.closeCart()"
      >
        <aside
          class="flex h-full w-full max-w-lg flex-col border-l border-[#E4D9C8] bg-[#FFFDF9] overflow-y-auto"
          (click)="$event.stopPropagation()"
          aria-label="Order Bag and Checkout"
        >
          <div
            class="flex items-start justify-between gap-4 border-b border-[#E4D9C8] px-6 py-5"
          >
            <div>
              <p class="text-xs font-medium text-[#C2522D]">
                Checkout Workbench
              </p>
              <h2
                class="mt-1 font-display text-2xl font-semibold text-[#231B16]"
              >
                @if (cart.activeRestaurant(); as rest) {
                  {{ rest.nom }}
                } @else {
                  Your FoodExpress Bag
                }
              </h2>
            </div>
            <button
              type="button"
              (click)="session.closeCart()"
              class="rounded-lg border border-[#E4D9C8] px-3 py-1.5 text-xs font-medium text-[#6B5B4E] hover:bg-[#F3ECE1] hover:text-[#231B16] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div class="flex-1 space-y-6 p-6">
            @if (!auth.isAuthenticated()) {
              <div
                class="flex items-center justify-between gap-3 rounded-xl border border-[#E7C697] bg-[#FDF6EA] px-4 py-3 text-xs text-[#231B16]"
              >
                <div>
                  <p class="font-semibold">Authentication required</p>
                  <p class="mt-0.5 text-[#6B5B4E]">
                    Sign in to attach your Bearer JWT and place your order.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="goToLogin()"
                  class="shrink-0 rounded-lg bg-[#C2522D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#A64120] cursor-pointer"
                >
                  Sign In →
                </button>
              </div>
            }

            @if (checkoutError(); as err) {
              <app-error-banner
                [error]="err"
                [showRetry]="false"
                (dismiss)="checkoutError.set(null)"
              />
            }

            @if (cart.items().length === 0) {
              <div
                class="rounded-xl border border-[#E4D9C8] bg-[#FAF7F2] p-8 text-center"
              >
                <p class="font-display text-lg font-medium text-[#231B16]">
                  Your bag is empty
                </p>
                <p class="mt-1.5 text-sm text-[#6B5B4E]">
                  Select available dishes from any restaurant in the catalog to
                  start an order.
                </p>
                <button
                  type="button"
                  (click)="goToCatalog()"
                  class="mt-4 rounded-lg bg-[#C2522D] px-4 py-2 text-xs font-medium text-white hover:bg-[#A64120] cursor-pointer"
                >
                  Browse Restaurants
                </button>
              </div>
            } @else {
              <!-- Line Items -->
              <section class="space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="text-xs font-semibold text-[#6B5B4E]">
                    Order Lines ({{ cart.totalCount() }})
                  </h3>
                  <button
                    type="button"
                    (click)="cart.clear()"
                    class="text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
                  >
                    Clear Bag
                  </button>
                </div>

                <ul
                  class="divide-y divide-[#E4D9C8] rounded-xl border border-[#E4D9C8] bg-[#FAF7F2]"
                >
                  @for (item of cart.items(); track item.produit.id) {
                    <li
                      class="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-medium text-[#231B16]">
                          {{ item.produit.nom }}
                        </p>
                        <p
                          class="mt-0.5 font-mono-tabular text-xs text-[#6B5B4E]"
                        >
                          {{
                            item.produit.prix
                              | currency: "EUR" : "symbol" : "1.2-2"
                          }}
                          each
                        </p>
                      </div>
                      <div class="flex items-center gap-2 shrink-0">
                        <div
                          class="inline-flex items-center rounded-lg border border-[#E4D9C8] bg-[#FFFDF9]"
                        >
                          <button
                            type="button"
                            (click)="
                              cart.updateQuantity(
                                item.produit.id,
                                item.quantite - 1
                              )
                            "
                            aria-label="Decrease quantity"
                            class="px-2.5 py-1 text-xs font-semibold text-[#231B16] hover:bg-[#F3ECE1] cursor-pointer"
                          >
                            −
                          </button>
                          <span
                            class="px-2 font-mono-tabular text-xs font-medium text-[#231B16]"
                          >
                            {{ item.quantite }}
                          </span>
                          <button
                            type="button"
                            (click)="
                              cart.updateQuantity(
                                item.produit.id,
                                item.quantite + 1
                              )
                            "
                            aria-label="Increase quantity"
                            class="px-2.5 py-1 text-xs font-semibold text-[#231B16] hover:bg-[#F3ECE1] cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                        <span
                          class="w-16 text-right font-mono-tabular text-xs font-semibold text-[#231B16]"
                        >
                          {{
                            item.produit.prix * item.quantite
                              | currency: "EUR" : "symbol" : "1.2-2"
                          }}
                        </span>
                      </div>
                    </li>
                  }
                </ul>
              </section>

              <!-- Reactive Checkout Form -->
              <form
                [formGroup]="checkoutForm"
                (ngSubmit)="submitOrder()"
                class="space-y-5"
              >
                <div>
                  <div class="flex items-center justify-between">
                    <label
                      for="checkout-address"
                      class="block text-xs font-semibold text-[#231B16]"
                    >
                      Delivery Address (adresseLivraison)
                    </label>
                    <span class="text-[11px] text-[#6B5B4E]">
                      Account: {{ api.userState()?.statut ?? "ACTIF" }}
                    </span>
                  </div>
                  <input
                    id="checkout-address"
                    type="text"
                    formControlName="adresseLivraison"
                    placeholder="24 Rue des Martyrs, 75009 Paris"
                    class="mt-1.5 w-full rounded-lg border border-[#E4D9C8] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#231B16] focus:border-[#C2522D] focus:outline-none"
                  />
                  @if (
                    checkoutForm.controls.adresseLivraison.invalid &&
                    checkoutForm.controls.adresseLivraison.touched
                  ) {
                    <p class="mt-1 text-xs text-[#B42318]">
                      Enter a complete delivery street address (minimum 5
                      characters).
                    </p>
                  }

                  <!-- Quick Saved Address Pickers -->
                  @if (api.userState()?.adresses; as savedAddresses) {
                    @if (savedAddresses.length > 0) {
                      <div class="mt-2 flex flex-wrap gap-1.5">
                        @for (addr of savedAddresses; track addr) {
                          <button
                            type="button"
                            (click)="selectSavedAddress(addr)"
                            class="rounded-md border px-2.5 py-1 text-[11px] transition-colors cursor-pointer truncate max-w-full"
                            [class]="
                              checkoutForm.controls.adresseLivraison.value ===
                              addr
                                ? 'border-[#C2522D] bg-[#FAEDE8] text-[#231B16] font-medium'
                                : 'border-[#E4D9C8] bg-[#FAF7F2] text-[#6B5B4E] hover:text-[#231B16]'
                            "
                          >
                            {{ addr }}
                          </button>
                        }
                      </div>
                    }
                  }
                </div>

                <div>
                  <label class="block text-xs font-semibold text-[#231B16]">
                    Payment Method (modePaiement)
                  </label>
                  <div class="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      (click)="setPaymentMethod('CARTE')"
                      class="rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                      [class]="
                        checkoutForm.controls.modePaiement.value === 'CARTE'
                          ? 'border-[#C2522D] bg-[#FAEDE8] text-[#231B16]'
                          : 'border-[#E4D9C8] bg-[#FAF7F2] text-[#6B5B4E] hover:text-[#231B16]'
                      "
                    >
                      <span class="block text-xs font-semibold"
                        >CARTE · Card</span
                      >
                      <span class="block text-[11px] opacity-80"
                        >Instant authorization</span
                      >
                    </button>
                    <button
                      type="button"
                      (click)="setPaymentMethod('ESPECES')"
                      class="rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                      [class]="
                        checkoutForm.controls.modePaiement.value === 'ESPECES'
                          ? 'border-[#C2522D] bg-[#FAEDE8] text-[#231B16]'
                          : 'border-[#E4D9C8] bg-[#FAF7F2] text-[#6B5B4E] hover:text-[#231B16]'
                      "
                    >
                      <span class="block text-xs font-semibold"
                        >ESPECES · Cash</span
                      >
                      <span class="block text-[11px] opacity-80"
                        >Collect on delivery</span
                      >
                    </button>
                  </div>
                </div>

                <!-- Totals Summary -->
                <div
                  class="space-y-2 rounded-xl border border-[#E4D9C8] bg-[#FAF7F2] p-4 text-sm"
                >
                  <div class="flex justify-between text-[#6B5B4E]">
                    <span>Items subtotal</span>
                    <span class="font-mono-tabular">
                      {{
                        cart.subtotal() | currency: "EUR" : "symbol" : "1.2-2"
                      }}
                    </span>
                  </div>
                  <div class="flex justify-between text-[#6B5B4E]">
                    <span>Delivery fee</span>
                    <span class="font-mono-tabular">
                      {{
                        cart.deliveryFee()
                          | currency: "EUR" : "symbol" : "1.2-2"
                      }}
                    </span>
                  </div>
                  <div
                    class="flex justify-between border-t border-[#E4D9C8] pt-2 text-base font-semibold text-[#231B16]"
                  >
                    <span>Total</span>
                    <span class="font-mono-tabular">
                      {{
                        cart.grandTotal() | currency: "EUR" : "symbol" : "1.2-2"
                      }}
                    </span>
                  </div>
                </div>

                @if (
                  checkoutForm.controls.clientId.invalid ||
                  checkoutForm.controls.restaurantId.invalid
                ) {
                  <p class="text-xs text-[#B42318]">
                    @if (checkoutForm.controls.clientId.invalid) {
                      Could not resolve your client account. Please sign in
                      again before ordering.
                    } @else {
                      No active restaurant selected for this bag.
                    }
                  </p>
                }

                <button
                  type="submit"
                  [disabled]="
                    submitting() ||
                    checkoutForm.invalid ||
                    lignesArray.length === 0
                  "
                  class="w-full rounded-lg bg-[#C2522D] px-5 py-3 text-sm font-medium text-white hover:bg-[#A64120] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  @if (submitting()) {
                    Submitting Order…
                  } @else {
                    Place Order ·
                    {{
                      cart.grandTotal() | currency: "EUR" : "symbol" : "1.2-2"
                    }}
                  }
                </button>
              </form>
            }
          </div>
        </aside>
      </div>
    }
  `,
})
export class CartCheckoutDrawerComponent {
  readonly session = inject(SessionStore);
  readonly auth = inject(AuthService);
  readonly cart = inject(CartStore);
  readonly api = inject(FoodExpressApiService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly checkoutError = signal<ApiErrorNormalized | null>(null);
  private lastResolvedClientId: number | null = null;
  private lastResolvedUserKey: string | null = null;

  readonly checkoutForm = this.fb.nonNullable.group({
    clientId: [0, [Validators.required, Validators.min(1)]],
    restaurantId: [0, [Validators.required, Validators.min(1)]],
    adresseLivraison: ["", [Validators.required, Validators.minLength(5)]],
    modePaiement: ["CARTE" as ModePaiement, [Validators.required]],
    lignes: this.fb.array<FormGroup>(
      [],
      [Validators.required, Validators.minLength(1)],
    ),
  });

  get lignesArray(): FormArray<FormGroup> {
    return this.checkoutForm.controls.lignes;
  }

  constructor() {
    effect(() => {
      const user = this.api.userState();
      const authUser = this.auth.user();
      const resolvedClientId =
        this.auth.clientId() ?? user?.clientId ?? user?.id ?? 0;
      const currentUserKey =
        authUser?.email?.trim().toLowerCase() ||
        authUser?.username?.trim().toLowerCase() ||
        user?.email?.trim().toLowerCase() ||
        user?.username?.trim().toLowerCase() ||
        null;

      const userSwitched =
        (resolvedClientId > 0 &&
          this.lastResolvedClientId !== null &&
          resolvedClientId !== this.lastResolvedClientId) ||
        (currentUserKey !== null &&
          this.lastResolvedUserKey !== null &&
          currentUserKey !== this.lastResolvedUserKey);

      if (resolvedClientId > 0) {
        this.lastResolvedClientId = resolvedClientId;
      }
      if (currentUserKey !== null) {
        this.lastResolvedUserKey = currentUserKey;
      }

      const restaurant = this.cart.activeRestaurant();
      const items = this.cart.items();
      const preferredAddress =
        (userSwitched ? "" : this.cart.selectedAddress()) ||
        user?.adresse ||
        user?.adresses?.[0] ||
        "";

      const nextAddress = userSwitched
        ? preferredAddress
        : this.checkoutForm.controls.adresseLivraison.value || preferredAddress;

      this.checkoutForm.patchValue(
        {
          clientId: resolvedClientId,
          restaurantId: restaurant?.id ?? 0,
          adresseLivraison: nextAddress,
        },
        { emitEvent: false },
      );

      this.lignesArray.clear({ emitEvent: false });
      for (const item of items) {
        this.lignesArray.push(
          this.fb.nonNullable.group({
            produitId: [
              item.produit.id,
              [Validators.required, Validators.min(1)],
            ],
            quantite: [item.quantite, [Validators.required, Validators.min(1)]],
            nomProduit: [item.produit.nom],
            prixUnitaire: [item.produit.prix],
          }),
          { emitEvent: false },
        );
      }
      this.checkoutForm.updateValueAndValidity({ emitEvent: false });
    });
  }

  selectSavedAddress(address: string): void {
    this.cart.setSelectedAddress(address);
    this.checkoutForm.controls.adresseLivraison.setValue(address);
  }

  setPaymentMethod(method: ModePaiement): void {
    this.checkoutForm.controls.modePaiement.setValue(method);
  }

  goToCatalog(): void {
    this.session.closeCart();
    void this.router.navigate(["/catalog"]);
  }

  goToLogin(): void {
    this.session.closeCart();
    void this.router.navigate(["/login"]);
  }

  submitOrder(): void {
    if (this.checkoutForm.invalid || this.lignesArray.length === 0) {
      this.checkoutForm.markAllAsTouched();
      return;
    }

    const raw = this.checkoutForm.getRawValue();
    const payload: CommandeRequest = {
      clientId: Number(raw.clientId),
      restaurantId: Number(raw.restaurantId),
      adresseLivraison: raw.adresseLivraison.trim(),
      modePaiement: raw.modePaiement,
      montantTotal: Number(this.cart.grandTotal().toFixed(2)),
      lignes: raw.lignes.map((l) => ({
        produitId: Number(l["produitId"]),
        quantite: Number(l["quantite"]),
        nomProduit:
          typeof l["nomProduit"] === "string" ? l["nomProduit"] : undefined,
        prixUnitaire:
          typeof l["prixUnitaire"] === "number" ? l["prixUnitaire"] : undefined,
      })),
    };

    this.submitting.set(true);
    this.checkoutError.set(null);

    this.api.createOrder(payload).subscribe({
      next: (created) => {
        this.submitting.set(false);
        this.cart.clear();
        this.session.closeCart();
        void this.router.navigate(["/orders", created.id]);
      },
      error: (err: ApiErrorNormalized) => {
        this.submitting.set(false);
        this.checkoutError.set(err);
      },
    });
  }
}
