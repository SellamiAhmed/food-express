import { CurrencyPipe } from "@angular/common";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import {
  ApiErrorNormalized,
  ProduitDto,
  ProduitWriteRequest,
  RestaurantDto,
} from "../../core/models/foodexpress.models";
import { AuthService } from "../../core/services/auth.service";
import { CartStore } from "../../core/services/cart.store";
import { FoodExpressApiService } from "../../core/services/foodexpress-api.service";
import { SessionStore } from "../../core/services/session.store";
import { ErrorBannerComponent } from "../../shared/components/error-banner.component";
import { resolveRestaurantImage } from "../../core/config/restaurant-images";
@Component({
  selector: "app-restaurant-detail",
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    ReactiveFormsModule,
    CurrencyPipe,
    ErrorBannerComponent,
  ],
  templateUrl: "./restaurant-detail.component.html",
  styleUrl: "./restaurant-detail.component.css",
})
export class RestaurantDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(FoodExpressApiService);
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  readonly cart = inject(CartStore);
  readonly session = inject(SessionStore);

  readonly restaurant = signal<RestaurantDto | null>(null);
  readonly products = signal<ProduitDto[]>([]);
  readonly loading = signal(true);
  readonly savingProduct = signal(false);
  readonly deletingProductId = signal<number | null>(null);
  readonly error = signal<ApiErrorNormalized | null>(null);
  readonly productFormError = signal<ApiErrorNormalized | null>(null);
  readonly validationAlert = signal<string | null>(null);
  readonly imageBroken = signal(false);

  readonly productEditorOpen = signal(false);
  readonly editingProductId = signal<number | null>(null);
  readonly confirmDeleteProductId = signal<number | null>(null);

  readonly selectedCategory = signal("All");
  readonly menuSearch = signal("");
  readonly availableOnly = signal(false);

  readonly productForm = this.fb.nonNullable.group({
    nom: ["", [Validators.required, Validators.minLength(2)]],
    categorie: ["Mains", [Validators.required, Validators.minLength(2)]],
    prix: [12, [Validators.required, Validators.min(0.1)]],
    description: [""],
    disponibilite: [true],
  });

  readonly categories = computed(() => {
    const unique = Array.from(new Set(this.products().map((p) => p.categorie)));
    return ["All", ...unique];
  });

  readonly filteredProducts = computed(() => {
    const cat = this.selectedCategory();
    const q = this.menuSearch().trim().toLowerCase();
    const onlyAvail = this.availableOnly();

    return this.products().filter((p) => {
      if (onlyAvail && !p.disponibilite) return false;
      if (cat !== "All" && p.categorie !== cat) return false;
      if (!q) return true;
      return (
        p.nom.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe(() => {
      this.loadDetail();
    });
  }

  loadDetail(): void {
    const id = Number(this.route.snapshot.paramMap.get("id"));
    this.loading.set(true);
    this.error.set(null);
    this.validationAlert.set(null);

    this.api.getRestaurantDetail(id).subscribe({
      next: ({ restaurant, produits }) => {
        this.imageBroken.set(false);
        this.restaurant.set(restaurant);
        this.restaurant.set(restaurant);
        this.products.set(produits);
        this.loading.set(false);
      },
      error: (err: ApiErrorNormalized) => {
        this.restaurant.set(null);
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  openCreateProduct(): void {
    this.editingProductId.set(null);
    this.productFormError.set(null);
    this.productForm.reset({
      nom: "",
      categorie: "Mains",
      prix: 12,
      description: "",
      disponibilite: true,
    });
    this.productEditorOpen.set(true);
  }

  openEditProduct(item: ProduitDto): void {
    this.editingProductId.set(item.id);
    this.productFormError.set(null);
    this.productForm.setValue({
      nom: item.nom,
      categorie: item.categorie,
      prix: item.prix,
      description: item.description,
      disponibilite: item.disponibilite,
    });
    this.productEditorOpen.set(true);
  }

  closeProductEditor(): void {
    this.productEditorOpen.set(false);
    this.editingProductId.set(null);
    this.productFormError.set(null);
  }

  toggleFormAvailability(): void {
    this.productForm.controls.disponibilite.setValue(
      !this.productForm.controls.disponibilite.value,
    );
  }

  saveProduct(restaurantId: number): void {
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      return;
    }
    const raw = this.productForm.getRawValue();
    const payload: ProduitWriteRequest = {
      restaurantId,
      nom: raw.nom.trim(),
      categorie: raw.categorie.trim(),
      prix: Number(raw.prix),
      description: raw.description.trim(),
      disponibilite: raw.disponibilite,
    };

    this.savingProduct.set(true);
    this.productFormError.set(null);
    const editId = this.editingProductId();
    const request$ = editId
      ? this.api.updateProduct(editId, payload)
      : this.api.createProduct(payload);

    request$.subscribe({
      next: (saved) => {
        if (editId) {
          this.products.update((list) =>
            list.map((p) => (p.id === editId ? saved : p)),
          );
        } else {
          this.products.update((list) => [saved, ...list]);
        }
        this.savingProduct.set(false);
        this.closeProductEditor();
      },
      error: (err: ApiErrorNormalized) => {
        this.savingProduct.set(false);
        this.productFormError.set(err);
      },
    });
  }
  getRestaurantImage(rest: RestaurantDto): string {
    return resolveRestaurantImage(rest);
  }

  toggleAvailability(item: ProduitDto): void {
    this.error.set(null);
    this.api
      .updateProduct(item.id, {
        restaurantId: item.restaurantId,
        nom: item.nom,
        categorie: item.categorie,
        prix: item.prix,
        description: item.description,
        disponibilite: !item.disponibilite,
      })
      .subscribe({
        next: (updated) => {
          this.products.update((list) =>
            list.map((p) => (p.id === item.id ? updated : p)),
          );
        },
        error: (err: ApiErrorNormalized) => {
          this.error.set(err);
        },
      });
  }

  removeProduct(id: number): void {
    this.confirmDeleteProductId.set(null);
    this.deletingProductId.set(id);
    this.error.set(null);
    this.api.deleteProduct(id).subscribe({
      next: () => {
        this.products.update((list) => list.filter((p) => p.id !== id));
        this.deletingProductId.set(null);
      },
      error: (err: ApiErrorNormalized) => {
        this.deletingProductId.set(null);
        this.error.set(err);
      },
    });
  }

  handleAdd(restaurant: RestaurantDto, product: ProduitDto): void {
    this.validationAlert.set(null);
    const result = this.cart.addItem(restaurant, product);
    if (
      !result.ok &&
      result.reason &&
      result.reason !== "SWITCH_CONFIRMATION_REQUIRED"
    ) {
      this.validationAlert.set(result.reason);
    }
  }
}
