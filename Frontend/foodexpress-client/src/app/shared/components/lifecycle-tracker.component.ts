import { Component, computed, input } from "@angular/core";
import {
  StatutCommande,
  StatutLivraison,
  StatutPaiement,
} from "../../core/models/foodexpress.models";

export interface LifecycleStep {
  code: string;
  label: string;
}

const ORDER_STEPS: LifecycleStep[] = [
  { code: "CREEE", label: "Created" },
  { code: "CONFIRMEE", label: "Confirmed" },
  { code: "EN_PREPARATION", label: "Kitchen" },
  { code: "PRETE", label: "Ready" },
  { code: "EN_LIVRAISON", label: "Transit" },
  { code: "LIVREE", label: "Delivered" },
];

const DELIVERY_STEPS: LifecycleStep[] = [
  { code: "EN_ATTENTE", label: "Awaiting Courier" },
  { code: "ASSIGNEE", label: "Assigned" },
  { code: "EN_COURS", label: "In Transit" },
  { code: "LIVREE", label: "Delivered" },
];

const PAYMENT_STEPS: LifecycleStep[] = [
  { code: "EN_ATTENTE", label: "Pending" },
  { code: "ACCEPTE", label: "Accepted / Settled" },
];

@Component({
  selector: "app-lifecycle-tracker",
  standalone: true,
  template: `
    @if (isTerminalBranch()) {
      <div
        class="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs"
        [class]="
          currentStatus() === 'ANNULEE' || currentStatus() === 'ECHOUE'
            ? 'border-[#F0C1BD] bg-[#FCECEB] text-[#B42318]'
            : 'border-[#D9CBB7] bg-[#F3ECE1] text-[#231B16]'
        "
      >
        <span class="font-semibold">{{ currentStatus() }}</span>
        <span class="text-xs opacity-90">
          @if (currentStatus() === "ANNULEE") {
            @if (domain() === "delivery") {
              Delivery cancelled before completion.
            } @else {
              Order cancelled before completion; settled card charges move to
              REMBOURSE.
            }
          } @else if (currentStatus() === "ECHOUE") {
            Payment failed authorization and requires retry or cash-on-delivery
            fallback.
          } @else {
            Payment refunded back to customer method.
          }
        </span>
      </div>
    } @else {
      <ol
        class="grid gap-2"
        [style.grid-template-columns]="
          'repeat(' + steps().length + ', minmax(0, 1fr))'
        "
      >
        @for (step of steps(); track step.code; let idx = $index) {
          <li class="flex flex-col gap-1.5 min-w-0">
            <div class="flex items-center gap-1.5">
              <div
                class="h-1.5 w-full rounded-full transition-colors duration-200"
                [class]="
                  idx <= activeIndex()
                    ? idx === activeIndex()
                      ? 'bg-[#C2522D]'
                      : 'bg-[#2E6F40]'
                    : 'bg-[#E4D9C8]'
                "
              ></div>
            </div>
            <div class="flex flex-col">
              <span
                class="truncate text-[11px] font-medium"
                [class]="
                  idx <= activeIndex() ? 'text-[#231B16]' : 'text-[#6B5B4E]/75'
                "
              >
                {{ step.label }}
              </span>
              <span
                class="hidden sm:block truncate font-mono-tabular text-[10px] text-[#6B5B4E]"
              >
                {{ step.code }}
              </span>
            </div>
          </li>
        }
      </ol>
    }
  `,
})
export class LifecycleTrackerComponent {
  readonly domain = input<"order" | "delivery" | "payment">("order");
  readonly currentStatus = input.required<
    StatutCommande | StatutLivraison | StatutPaiement
  >();

  readonly steps = computed(() => {
    const kind = this.domain();
    if (kind === "delivery") return DELIVERY_STEPS;
    if (kind === "payment") return PAYMENT_STEPS;
    return ORDER_STEPS;
  });

  readonly isTerminalBranch = computed(() => {
    const s = this.currentStatus();
    return s === "ANNULEE" || s === "ECHOUE" || s === "REMBOURSE";
  });

  readonly activeIndex = computed(() => {
    const list = this.steps();
    const status = this.currentStatus();
    if (
      this.domain() === "payment" &&
      (status === "PAYE" || status === "ACCEPTE")
    ) {
      return list.length - 1;
    }
    const idx = list.findIndex((item) => item.code === status);
    return idx >= 0 ? idx : 0;
  });
}
