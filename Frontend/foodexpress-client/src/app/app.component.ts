import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { CartStore } from './core/services/cart.store';
import { SessionStore } from './core/services/session.store';
import { CartCheckoutDrawerComponent } from './shared/components/cart-checkout-drawer.component';
import { RestaurantSwitchModalComponent } from './shared/components/restaurant-switch-modal.component';
import { ToastContainerComponent } from './shared/components/toast-container.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    CartCheckoutDrawerComponent,
    RestaurantSwitchModalComponent,
    ToastContainerComponent,
  ],
  template: `
    <div class="min-h-screen flex flex-col bg-[#FAF7F2] text-[#231B16]">
      @if (showAppChrome()) {
        <!-- Top Navigation Bar -->
        <header class="sticky top-0 z-30 border-b border-[#E4D9C8] bg-[#FFFDF9]/95 backdrop-blur-xs">
          <div class="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-4 py-3.5 sm:px-6 lg:px-8">
            <!-- Zone 1: Brand Wordmark -->
            <a
              routerLink="/catalog"
              class="font-display text-xl font-semibold tracking-tight text-[#231B16] whitespace-nowrap shrink-0"
            >
              FoodExpress
            </a>

            <!-- Zone 2: Single-Line Navigation Links -->
            <nav
              aria-label="Primary navigation"
              class="hidden md:flex items-center gap-7 text-sm font-medium text-[#6B5B4E]"
            >
              <a
                routerLink="/catalog"
                routerLinkActive="text-[#231B16] underline decoration-[#C2522D] decoration-2 underline-offset-8"
                class="hover:text-[#231B16] transition-colors whitespace-nowrap shrink-0"
              >
                Catalog
              </a>
              <a
                routerLink="/orders"
                routerLinkActive="text-[#231B16] underline decoration-[#C2522D] decoration-2 underline-offset-8"
                class="hover:text-[#231B16] transition-colors whitespace-nowrap shrink-0"
              >
                Orders
              </a>
              <a
                routerLink="/payments"
                routerLinkActive="text-[#231B16] underline decoration-[#C2522D] decoration-2 underline-offset-8"
                class="hover:text-[#231B16] transition-colors whitespace-nowrap shrink-0"
              >
                Payments
              </a>
              <a
                routerLink="/deliveries"
                routerLinkActive="text-[#231B16] underline decoration-[#C2522D] decoration-2 underline-offset-8"
                class="hover:text-[#231B16] transition-colors whitespace-nowrap shrink-0"
              >
                Deliveries
              </a>
              <a
                routerLink="/profile"
                routerLinkActive="text-[#231B16] underline decoration-[#C2522D] decoration-2 underline-offset-8"
                class="hover:text-[#231B16] transition-colors whitespace-nowrap shrink-0"
              >
                Profile
              </a>
            </nav>

            <!-- Zone 3: Checkout Bag + Authenticated User & Sign Out -->
            <div class="flex items-center gap-3 shrink-0">
              <button
                type="button"
                (click)="session.openCart()"
                class="rounded-lg bg-[#C2522D] px-4 py-2 text-xs font-medium text-white hover:bg-[#A64120] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                @if (cart.totalCount() > 0) {
                  Bag ({{ cart.totalCount() }})
                } @else {
                  Checkout Bag
                }
              </button>

              @if (auth.user(); as authUser) {
                <div class="hidden sm:flex items-center gap-2.5 border-l border-[#E4D9C8] pl-3 text-xs">
                  <a
                    routerLink="/profile"
                    class="font-medium text-[#231B16] hover:text-[#C2522D] whitespace-nowrap max-w-[140px] truncate"
                  >
                    {{ authUser.fullName || authUser.username }}
                  </a>
                  <span class="rounded-md border border-[#E4D9C8] bg-[#FAF7F2] px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[#6B5B4E] whitespace-nowrap">
                    {{ auth.primaryRoleLabel() }}
                  </span>
                </div>
              }

              <button
                type="button"
                (click)="auth.logout()"
                class="rounded-lg border border-[#E4D9C8] bg-[#FFFDF9] px-3 py-2 text-xs font-medium text-[#6B5B4E] hover:border-[#F0C1BD] hover:bg-[#FCECEB] hover:text-[#B42318] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>

          <!-- Mobile Horizontal Navigation Strip -->
          <nav
            aria-label="Mobile navigation"
            class="flex md:hidden items-center justify-between gap-4 overflow-x-auto border-t border-[#E4D9C8] px-4 py-2 text-xs font-medium text-[#6B5B4E]"
          >
            <div class="flex items-center gap-5">
              <a
                routerLink="/catalog"
                routerLinkActive="text-[#C2522D] font-semibold"
                class="whitespace-nowrap shrink-0"
              >
                Catalog
              </a>
              <a
                routerLink="/orders"
                routerLinkActive="text-[#C2522D] font-semibold"
                class="whitespace-nowrap shrink-0"
              >
                Orders
              </a>
              <a
                routerLink="/payments"
                routerLinkActive="text-[#C2522D] font-semibold"
                class="whitespace-nowrap shrink-0"
              >
                Payments
              </a>
              <a
                routerLink="/deliveries"
                routerLinkActive="text-[#C2522D] font-semibold"
                class="whitespace-nowrap shrink-0"
              >
                Deliveries
              </a>
              <a
                routerLink="/profile"
                routerLinkActive="text-[#C2522D] font-semibold"
                class="whitespace-nowrap shrink-0"
              >
                Profile
              </a>
            </div>
            @if (auth.user(); as authUser) {
              <span class="font-mono-tabular text-[11px] text-[#6B5B4E] whitespace-nowrap shrink-0">
                {{ authUser.username }} · {{ auth.primaryRoleLabel() }}
              </span>
            }
          </nav>
        </header>
      } @else {
        <!-- Minimal Auth Header -->
        <header class="border-b border-[#E4D9C8] bg-[#FFFDF9]/95">
          <div class="mx-auto flex max-w-[1280px] items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
            <span class="font-display text-xl font-semibold tracking-tight text-[#231B16]">
              FoodExpress
            </span>
            <span class="text-xs text-[#6B5B4E]">
              Authenticated Ordering &amp; Dispatch
            </span>
          </div>
        </header>
      }

      <!-- Main Viewport -->
      <main class="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <router-outlet />
      </main>

      @if (showAppChrome()) {
        <!-- Quiet Editorial Footer -->
        <footer class="border-t border-[#E4D9C8] bg-[#FFFDF9]">
          <div class="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-6 text-xs text-[#6B5B4E] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p>© 2026 FoodExpress · Microservices Storefront &amp; Dispatch Console</p>
            <div class="flex flex-wrap items-center gap-5">
              <a routerLink="/catalog" class="hover:text-[#231B16]">Catalog</a>
              <a routerLink="/orders" class="hover:text-[#231B16]">Orders</a>
              <a routerLink="/payments" class="hover:text-[#231B16]">Payments</a>
              <a routerLink="/deliveries" class="hover:text-[#231B16]">Deliveries</a>
              <a routerLink="/profile" class="hover:text-[#231B16]">Profile</a>
            </div>
          </div>
        </footer>

        <app-cart-checkout-drawer />
        <app-restaurant-switch-modal />
      }

      <app-toast-container />
    </div>
  `,
})
export class AppComponent {
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly cart = inject(CartStore);
  readonly auth = inject(AuthService);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  readonly isAuthRoute = computed(() => {
    const url = this.currentUrl();
    return url.startsWith('/login') || url.startsWith('/register');
  });

  readonly showAppChrome = computed(
    () => this.auth.isAuthenticated() && !this.isAuthRoute()
  );
}
