import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div
      aria-live="polite"
      class="fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 pointer-events-none"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 shadow-sm transition-all duration-200"
          [class]="toneClasses(toast.type)"
        >
          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="text-xs font-semibold tracking-tight">{{ toast.title }}</p>
            @if (toast.detail) {
              <p class="text-xs opacity-85 break-words">{{ toast.detail }}</p>
            }
          </div>
          <button
            type="button"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Dismiss notification"
            class="rounded p-1 text-xs opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);

  toneClasses(type: 'success' | 'error' | 'warning' | 'info'): string {
    switch (type) {
      case 'success':
        return 'border-[#C5DEC9] bg-[#FFFDF9] text-[#231B16]';
      case 'error':
        return 'border-[#F0C1BD] bg-[#FCECEB] text-[#B42318]';
      case 'warning':
        return 'border-[#EBD2AE] bg-[#FDF4E7] text-[#9A560E]';
      default:
        return 'border-[#E4D9C8] bg-[#FFFDF9] text-[#231B16]';
    }
  }
}
