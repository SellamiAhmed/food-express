import { RestaurantDto } from "../models/foodexpress.models";

export const RESTAURANT_CATALOG_IMAGES: readonly string[] = [
  "assets/images/hero_foodexpress_spread_1797238634091.jpg",
  "assets/images/rest_atelier_bistro_1797238630807.jpg",
  "assets/images/rest_forno_rosso_1797238632174.jpg",
  "assets/images/rest_kumo_ramen_1797238633614.jpg",
  "assets/images/rest_maison_matcha_1797238632541.jpg",
  "assets/images/rest_mezze_levante_1797238634035.jpg",
];

export function resolveRestaurantImage(
  restaurant: Pick<RestaurantDto, "id" | "imageUrl">,
): string {
  const custom = restaurant.imageUrl?.trim();
  if (custom) {
    return custom.startsWith("http") ||
      custom.startsWith("/") ||
      custom.startsWith("assets/")
      ? custom
      : `assets/images/${custom}`;
  }

  const index =
    Math.abs(Number(restaurant.id) || 0) % RESTAURANT_CATALOG_IMAGES.length;
  return RESTAURANT_CATALOG_IMAGES[index];
}
