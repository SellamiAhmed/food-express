import { Component, computed, input } from "@angular/core";
import {
  StatutCommande,
  StatutLivraison,
  StatutPaiement,
  StatutUtilisateur,
} from "../../core/models/foodexpress.models";

export type AnyDomainStatus =
  | StatutCommande
  | StatutPaiement
  | StatutLivraison
  | StatutUtilisateur;

interface StatusMeta {
  label: string;
  toneClass: string;
  iconPath: string;
}

const STATUS_MAP: Record<AnyDomainStatus, StatusMeta> = {
  CREEE: {
    label: "CREEE · Created",
    toneClass: "bg-[#F3ECE1] text-[#231B16] border-[#D9CBB7]",
    iconPath: "M12 6v6l4 2",
  },
  CONFIRMEE: {
    label: "CONFIRMEE · Confirmed",
    toneClass: "bg-[#EEF4EF] text-[#2E6F40] border-[#C5DEC9]",
    iconPath: "M5 13l4 4L19 7",
  },
  EN_PREPARATION: {
    label: "EN_PREPARATION · Cooking",
    toneClass: "bg-[#FDF4E7] text-[#9A560E] border-[#EBD2AE]",
    iconPath: "M12 3v3m0 12v3M4.93 4.93l2.12 2.12m9.9 9.9l2.12 2.12",
  },
  PRETE: {
    label: "PRETE · Ready",
    toneClass: "bg-[#FDF4E7] text-[#B46914] border-[#E7C697]",
    iconPath: "M20 7l-8 10-5-5",
  },
  EN_LIVRAISON: {
    label: "EN_LIVRAISON · En Route",
    toneClass: "bg-[#FAEDE8] text-[#A64120] border-[#E9C1B3]",
    iconPath: "M3 12h13m0 0l-4-4m4 4l-4 4",
  },
  LIVREE: {
    label: "LIVREE · Delivered",
    toneClass: "bg-[#EEF4EF] text-[#2E6F40] border-[#C5DEC9]",
    iconPath: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
  },
  ANNULEE: {
    label: "ANNULEE · Cancelled",
    toneClass: "bg-[#FCECEB] text-[#B42318] border-[#F0C1BD]",
    iconPath: "M6 18L18 6M6 6l12 12",
  },
  EN_ATTENTE: {
    label: "EN_ATTENTE · Pending",
    toneClass: "bg-[#FDF4E7] text-[#9A560E] border-[#EBD2AE]",
    iconPath: "M12 8v4l2.5 2.5",
  },
  ACCEPTE: {
    label: "ACCEPTE · Accepted",
    toneClass: "bg-[#EEF4EF] text-[#2E6F40] border-[#C5DEC9]",
    iconPath: "M5 13l4 4L19 7",
  },
  PAYE: {
    label: "PAYE · Paid",
    toneClass: "bg-[#EEF4EF] text-[#2E6F40] border-[#C5DEC9]",
    iconPath: "M5 13l4 4L19 7",
  },
  ECHOUE: {
    label: "ECHOUE · Failed",
    toneClass: "bg-[#FCECEB] text-[#B42318] border-[#F0C1BD]",
    iconPath: "M12 9v4m0 4h.01",
  },
  REMBOURSE: {
    label: "REMBOURSE · Refunded",
    toneClass: "bg-[#F3ECE1] text-[#6B5B4E] border-[#D9CBB7]",
    iconPath: "M9 14l-4-4 4-4m-4 4h11a4 4 0 010 8h-1",
  },
  ASSIGNEE: {
    label: "ASSIGNEE · Assigned",
    toneClass: "bg-[#F3ECE1] text-[#231B16] border-[#D9CBB7]",
    iconPath:
      "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  },
  EN_COURS: {
    label: "EN_COURS · In Transit",
    toneClass: "bg-[#FAEDE8] text-[#A64120] border-[#E9C1B3]",
    iconPath: "M5 8h14l-1.5 11h-11L5 8zm4-3a3 3 0 016 0",
  },
  ACTIF: {
    label: "ACTIF · Active",
    toneClass: "bg-[#EEF4EF] text-[#2E6F40] border-[#C5DEC9]",
    iconPath: "M5 13l4 4L19 7",
  },
  BLOQUE: {
    label: "BLOQUE · Blocked",
    toneClass: "bg-[#FCECEB] text-[#B42318] border-[#F0C1BD]",
    iconPath: "M18.364 5.636l-12.728 12.728M5.636 5.636l12.728 12.728",
  },
};

@Component({
  selector: "app-status-badge",
  standalone: true,
  template: `
    <span
      class="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium tracking-tight whitespace-nowrap shrink-0"
      [class]="meta().toneClass"
    >
      <svg
        class="h-3.5 w-3.5 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path [attr.d]="meta().iconPath" />
      </svg>
      <span>{{ compact() ? shortCode() : meta().label }}</span>
    </span>
  `,
})
export class StatusBadgeComponent {
  readonly status = input.required<AnyDomainStatus>();
  readonly compact = input<boolean>(false);

  readonly meta = computed<StatusMeta>(
    () => STATUS_MAP[this.status()] ?? STATUS_MAP["EN_ATTENTE"],
  );
  readonly shortCode = computed(() => this.status());
}
