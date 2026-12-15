import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  title: string;
  detail?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  readonly toasts = signal<ToastMessage[]>([]);

  show(type: ToastType, title: string, detail?: string, durationMs = 4500): void {
    const id = this.nextId++;
    this.toasts.update((list) => [...list.slice(-3), { id, type, title, detail }]);
    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(title: string, detail?: string): void {
    this.show('success', title, detail);
  }

  error(title: string, detail?: string): void {
    this.show('error', title, detail, 6000);
  }

  warning(title: string, detail?: string): void {
    this.show('warning', title, detail, 5000);
  }

  info(title: string, detail?: string): void {
    this.show('info', title, detail);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((item) => item.id !== id));
  }
}
