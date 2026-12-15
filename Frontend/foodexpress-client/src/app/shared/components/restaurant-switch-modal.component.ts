import { Component, inject } from '@angular/core';
import { CartStore } from '../../core/services/cart.store';

@Component({
  selector: 'app-restaurant-switch-modal',
  standalone: true,
  template: `
    @if (cart.pendingSwitch(); as pending) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-[#231B16]/40 p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="switch-title"
      >
        <div
          class="w-full max-w-md rounded-2xl border border-[#E4D9C8] bg-[#FFFDF9] p-6 shadow-lg"
        >
          <p class="text-xs font-medium text-[#C2522D]">Single-Restaurant Cart Policy</p>
          <h2 id="switch-title" class="mt-1.5 font-display text-xl font-semibold text-[#231B16]">
            Start a new bag with {{ pending.restaurant.nom }}?
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-[#6B5B4E]">
            Your bag currently holds {{ cart.totalCount() }} item(s) from
            <span class="font-semibold text-[#231B16]">{{ cart.activeRestaurant()?.nom }}</span>.
            FoodExpress orders are fulfilled by one kitchen at a time.
          </p>

          <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              (click)="cart.cancelRestaurantSwitch()"
              class="rounded-lg border border-[#E4D9C8] bg-[#FFFDF9] px-4 py-2 text-sm font-medium text-[#231B16] hover:bg-[#F3ECE1] transition-colors cursor-pointer whitespace-nowrap"
            >
              Keep Current Bag
            </button>
            <button
              type="button"
              (click)="cart.confirmRestaurantSwitch()"
              class="rounded-lg bg-[#C2522D] px-4 py-2 text-sm font-medium text-white hover:bg-[#A64120] transition-colors cursor-pointer whitespace-nowrap"
            >
              Replace Bag & Add Item
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class RestaurantSwitchModalComponent {
  readonly cart = inject(CartStore);
}
