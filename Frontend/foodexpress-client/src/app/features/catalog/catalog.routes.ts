import { Routes } from '@angular/router';

export const CATALOG_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./catalog-list.component').then((m) => m.CatalogListComponent),
  },
  {
    path: 'restaurants/:id',
    loadComponent: () =>
      import('./restaurant-detail.component').then((m) => m.RestaurantDetailComponent),
  },
];
