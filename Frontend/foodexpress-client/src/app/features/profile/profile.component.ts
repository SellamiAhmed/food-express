import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ApiErrorNormalized,
  StatutUtilisateur,
  UtilisateurDto,
} from '../../core/models/foodexpress.models';
import { AuthService } from '../../core/services/auth.service';
import { CartStore } from '../../core/services/cart.store';
import { FoodExpressApiService } from '../../core/services/foodexpress-api.service';
import { ToastService } from '../../core/services/toast.service';
import { ErrorBannerComponent } from '../../shared/components/error-banner.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, StatusBadgeComponent, ErrorBannerComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css',
})
export class ProfileComponent implements OnInit {
  private readonly api = inject(FoodExpressApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  readonly cart = inject(CartStore);
  readonly auth = inject(AuthService);

  readonly user = signal<UtilisateurDto | null>(null);
  readonly addresses = signal<string[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly readOnlyNotice = signal<string | null>(null);

  readonly profileForm = this.fb.nonNullable.group({
    id: [0, [Validators.required]],
    username: [''],
    prenom: [''],
    nom: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    telephone: [''],
    adresse: [''],
    statut: ['ACTIF' as StatutUtilisateur, [Validators.required]],
  });

  readonly newAddressForm = this.fb.nonNullable.group({
    address: ['', [Validators.required, Validators.minLength(5)]],
  });

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.error.set(null);
    this.readOnlyNotice.set(null);

    this.api.getProfile().subscribe({
      next: (u) => {
        this.user.set(u);
        const list =
          u.adresses.length > 0
            ? [...u.adresses]
            : u.adresse
              ? [u.adresse]
              : [];
        this.addresses.set(list);
        if (list.length > 0 && !this.cart.selectedAddress()) {
          this.cart.setSelectedAddress(list[0]);
        }

        this.profileForm.patchValue({
          id: u.clientId ?? u.id,
          username: u.username ?? '',
          prenom: u.prenom ?? '',
          nom: u.nom,
          email: u.email,
          telephone: u.telephone,
          adresse: u.adresse ?? list[0] ?? '',
          statut: u.statut,
        });
        this.loading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  selectAddress(addr: string): void {
    this.cart.setSelectedAddress(addr);
    this.toast.success('Checkout address updated', addr);
  }

  addAddress(): void {
    if (this.newAddressForm.invalid) return;
    const value = this.newAddressForm.controls.address.value.trim();
    if (!value) return;
    this.addresses.update((list) => [...list, value]);
    this.newAddressForm.reset({ address: '' });
    this.persistUser();
  }

  removeAddress(index: number): void {
    const removed = this.addresses()[index];
    this.addresses.update((list) => list.filter((_, i) => i !== index));
    if (this.cart.selectedAddress() === removed && this.addresses().length > 0) {
      this.cart.setSelectedAddress(this.addresses()[0]);
    }
    this.persistUser();
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.persistUser();
  }

  private persistUser(): void {
    const raw = this.profileForm.getRawValue();
    const primaryAddr = raw.adresse.trim() || this.addresses()[0] || '';
    const mergedAddresses = primaryAddr
      ? Array.from(new Set([primaryAddr, ...this.addresses()]))
      : this.addresses();

    const payload: UtilisateurDto = {
      id: raw.id,
      clientId: raw.id,
      username: raw.username.trim(),
      prenom: raw.prenom.trim(),
      nom: raw.nom.trim(),
      email: raw.email.trim(),
      telephone: raw.telephone.trim(),
      adresse: primaryAddr,
      role: this.user()?.role ?? this.auth.roles()[0],
      statut: this.user()?.statut ?? raw.statut,
      adresses: mergedAddresses,
    };

    this.saving.set(true);
    this.readOnlyNotice.set(null);

    this.api.updateProfile(payload).subscribe({
      next: (updated) => {
        this.user.set(updated);
        this.addresses.set([...updated.adresses]);
        this.saving.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.saving.set(false);
        if (err.status === 404 || err.status === 405 || err.status === 501 || err.status === 403) {
          this.readOnlyNotice.set(
            `Profile updates are currently read-only on this User Service (${err.status} · ${err.erreur}). Saved checkout address selection still works locally.`
          );
          return;
        }
        this.error.set(err);
      },
    });
  }
}
