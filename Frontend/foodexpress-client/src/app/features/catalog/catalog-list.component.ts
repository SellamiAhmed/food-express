import { CurrencyPipe } from "@angular/common";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { RouterLink } from "@angular/router";
import { FOODEXPRESS_ENV } from "../../core/config/environment";
import { resolveRestaurantImage } from "../../core/config/restaurant-images";
import {
  ApiErrorNormalized,
  RestaurantDto,
  RestaurantWriteRequest,
} from "../../core/models/foodexpress.models";
import { AuthService } from "../../core/services/auth.service";
import { CartStore } from "../../core/services/cart.store";
import { FoodExpressApiService } from "../../core/services/foodexpress-api.service";
import { ErrorBannerComponent } from "../../shared/components/error-banner.component";

@Component({
  selector: "app-catalog-list",
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    ReactiveFormsModule,
    CurrencyPipe,
    ErrorBannerComponent,
  ],
  templateUrl: "./catalog-list.component.html",
  styleUrl: "./catalog-list.component.css",
})
export class CatalogListComponent implements OnInit {
  private readonly api = inject(FoodExpressApiService);
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  readonly cart = inject(CartStore);

  readonly heroImage = FOODEXPRESS_ENV.heroImage;
  readonly restaurants = signal<RestaurantDto[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deletingId = signal<number | null>(null);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly formError = signal<ApiErrorNormalized | null>(null);
  readonly searchQuery = signal("");
  readonly selectedCuisine = signal("All");
  readonly openOnly = signal(false);
  readonly brokenImages = signal<Set<number>>(new Set());

  readonly editorOpen = signal(false);
  readonly editingRestaurantId = signal<number | null>(null);
  readonly confirmDeleteId = signal<number | null>(null);

  readonly restaurantForm = this.fb.nonNullable.group({
    nom: ["", [Validators.required, Validators.minLength(2)]],
    cuisine: ["", [Validators.required, Validators.minLength(2)]],
    adresse: ["", [Validators.required, Validators.minLength(4)]],
    telephone: [""],
    description: [""],
    fraisLivraison: [2.5, [Validators.required, Validators.min(0)]],
    ouvert: [true],
  });

  readonly cuisines = computed(() => {
    const unique = Array.from(
      new Set(this.restaurants().map((r) => r.cuisine)),
    );
    return ["All", ...unique];
  });

  readonly filteredRestaurants = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const cuisine = this.selectedCuisine();
    const onlyOpen = this.openOnly();

    return this.restaurants().filter((r) => {
      if (onlyOpen && !r.ouvert) return false;
      if (cuisine !== "All" && r.cuisine !== cuisine) return false;
      if (!q) return true;
      return (
        r.nom.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.adresse.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });
  });

  ngOnInit(): void {
    this.loadRestaurants();
  }

  getRestaurantImage(rest: RestaurantDto): string {
    return resolveRestaurantImage(rest);
  }

  loadRestaurants(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getRestaurants().subscribe({
      next: (list) => {
        this.restaurants.set(list);
        this.loading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  openCreate(): void {
    this.editingRestaurantId.set(null);
    this.formError.set(null);
    this.restaurantForm.reset({
      nom: "",
      cuisine: "",
      adresse: "",
      telephone: "",
      description: "",
      fraisLivraison: 2.5,
      ouvert: true,
    });
    this.editorOpen.set(true);
  }

  openEdit(rest: RestaurantDto): void {
    this.editingRestaurantId.set(rest.id);
    this.formError.set(null);
    this.restaurantForm.setValue({
      nom: rest.nom,
      cuisine: rest.cuisine,
      adresse: rest.adresse,
      telephone: rest.telephone ?? "",
      description: rest.description,
      fraisLivraison: rest.fraisLivraison,
      ouvert: rest.ouvert,
    });
    this.editorOpen.set(true);
  }

  closeEditor(): void {
    this.editorOpen.set(false);
    this.editingRestaurantId.set(null);
    this.formError.set(null);
  }

  toggleFormOpenState(): void {
    this.restaurantForm.controls.ouvert.setValue(
      !this.restaurantForm.controls.ouvert.value,
    );
  }

  saveRestaurant(): void {
    if (this.restaurantForm.invalid) {
      this.restaurantForm.markAllAsTouched();
      return;
    }

    const raw = this.restaurantForm.getRawValue();
    const payload: RestaurantWriteRequest = {
      nom: raw.nom.trim(),
      cuisine: raw.cuisine.trim(),
      adresse: raw.adresse.trim(),
      telephone: raw.telephone.trim(),
      description: raw.description.trim(),
      fraisLivraison: Number(raw.fraisLivraison),
      ouvert: raw.ouvert,
    };

    this.saving.set(true);
    this.formError.set(null);
    const editId = this.editingRestaurantId();
    const request$ = editId
      ? this.api.updateRestaurant(editId, payload)
      : this.api.createRestaurant(payload);

    request$.subscribe({
      next: (saved) => {
        if (editId) {
          this.restaurants.update((list) =>
            list.map((r) => (r.id === editId ? saved : r)),
          );
        } else {
          this.restaurants.update((list) => [saved, ...list]);
        }
        this.saving.set(false);
        this.closeEditor();
      },
      error: (err: ApiErrorNormalized) => {
        this.saving.set(false);
        this.formError.set(err);
      },
    });
  }

  removeRestaurant(id: number): void {
    this.confirmDeleteId.set(null);
    this.deletingId.set(id);
    this.error.set(null);
    this.api.deleteRestaurant(id).subscribe({
      next: () => {
        this.restaurants.update((list) => list.filter((r) => r.id !== id));
        this.deletingId.set(null);
      },
      error: (err: ApiErrorNormalized) => {
        this.deletingId.set(null);
        this.error.set(err);
      },
    });
  }

  resetFilters(): void {
    this.searchQuery.set("");
    this.selectedCuisine.set("All");
    this.openOnly.set(false);
  }

  markImageBroken(id: number): void {
    this.brokenImages.update((set) => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }
}
