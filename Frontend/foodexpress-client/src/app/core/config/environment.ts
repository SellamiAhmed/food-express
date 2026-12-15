import { DEFAULT_GATEWAY_CONFIG } from "./gateway.config";

export const FOODEXPRESS_ENV = {
  defaultGatewayUrl: DEFAULT_GATEWAY_CONFIG.apiGatewayUrl,
  defaultKeycloakUrl: DEFAULT_GATEWAY_CONFIG.keycloakUrl,
  defaultKeycloakRealm: DEFAULT_GATEWAY_CONFIG.keycloakRealm,
  defaultKeycloakClientId: DEFAULT_GATEWAY_CONFIG.keycloakClientId,
  heroImage: "assets/images/hero_foodexpress_spread_1797238634091.jpg",
  restaurantImages: {
    bistro: "/src/assets/images/rest_atelier_bistro_1797238630807.jpg",
    pizza: "/src/assets/images/rest_forno_rosso_1797238632174.jpg",
    ramen: "/src/assets/images/rest_kumo_ramen_1797238633614.jpg",
    mezze: "/src/assets/images/rest_mezze_levante_1797238634035.jpg",
    bakery: "/src/assets/images/rest_maison_matcha_1797238632541.jpg",
  },
} as const;
