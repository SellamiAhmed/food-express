import { Component, input, output } from '@angular/core';
import { ApiErrorNormalized } from '../../core/models/foodexpress.models';

@Component({
  selector: 'app-error-banner',
  standalone: true,
  template: `
    @if (error(); as err) {
      <div
        role="alert"
        class="rounded-xl border border-[#F0C1BD] bg-[#FCECEB] px-5 py-4 text-[#231B16]"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="space-y-1">
            <div class="flex items-center gap-2 text-xs font-semibold text-[#B42318]">
              <span class="font-mono-tabular">HTTP {{ err.status }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ err.erreur }}</span>
            </div>
            <p class="text-sm font-medium text-[#231B16]">{{ err.message }}</p>
            <p class="text-xs text-[#6B5B4E]">{{ err.actionHint }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            @if (showRetry()) {
              <button
                type="button"
                (click)="retry.emit()"
                class="rounded-lg border border-[#D9CBB7] bg-[#FFFDF9] px-3 py-1.5 text-xs font-medium text-[#231B16] hover:bg-[#F3ECE1] transition-colors whitespace-nowrap cursor-pointer"
              >
                Retry Request
              </button>
            }
            <button
              type="button"
              (click)="dismiss.emit()"
              class="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#6B5B4E] hover:text-[#231B16] transition-colors whitespace-nowrap cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ErrorBannerComponent {
  readonly error = input<ApiErrorNormalized | null>(null);
  readonly showRetry = input<boolean>(true);
  readonly retry = output<void>();
  readonly dismiss = output<void>();
}
