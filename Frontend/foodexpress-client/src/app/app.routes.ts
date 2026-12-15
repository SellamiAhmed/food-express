import { Routes } from "@angular/router";
import { authGuard } from "./core/guards/auth.guard";

export const APP_ROUTES: Routes = [
  {
    path: "",
    pathMatch: "full",
    redirectTo: "catalog",
  },
  {
    path: "",
    loadChildren: () =>
      import("./features/auth/auth.routes").then((m) => m.AUTH_ROUTES),
  },
  {
    path: "catalog",
    canActivate: [authGuard],
    loadChildren: () =>
      import("./features/catalog/catalog.routes").then((m) => m.CATALOG_ROUTES),
  },
  {
    path: "restaurants/:id",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./features/catalog/restaurant-detail.component").then(
        (m) => m.RestaurantDetailComponent,
      ),
  },
  {
    path: "orders",
    canActivate: [authGuard],
    loadChildren: () =>
      import("./features/orders/orders.routes").then((m) => m.ORDERS_ROUTES),
  },
  {
    path: "profile",
    canActivate: [authGuard],
    loadChildren: () =>
      import("./features/profile/profile.routes").then((m) => m.PROFILE_ROUTES),
  },
  {
    path: "payments",
    canActivate: [authGuard],
    loadChildren: () =>
      import("./features/payments/payments.routes").then(
        (m) => m.PAYMENTS_ROUTES,
      ),
  },
  {
    path: "deliveries",
    canActivate: [authGuard],
    loadChildren: () =>
      import("./features/deliveries/deliveries.routes").then(
        (m) => m.DELIVERIES_ROUTES,
      ),
  },
  {
    path: "**",
    redirectTo: "catalog",
  },
];
