package tn.zynix.gateway09.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.web.server.SecurityWebFilterChain;
import reactor.core.publisher.Mono;

import java.util.Collection;
import java.util.List;
import java.util.Map;

@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain securityFilterChain(ServerHttpSecurity http) {

        return http
                .csrf(ServerHttpSecurity.CsrfSpec::disable)

                .authorizeExchange(ex -> ex

                        // 0. Requêtes preflight CORS (OPTIONS) sans token JWT
                        .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                        // 0b. Authentification / inscription publique via la Gateway
                        .pathMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login", "/api/User/register").permitAll()
                        .pathMatchers("/api/auth/**").permitAll()


                        // 1. Consultation publique des restaurants et produits
                        .pathMatchers(HttpMethod.GET,
                                "/restaurants/**",
                                "/produits/**"
                        ).permitAll()

                        // 2. Swagger public
                        .pathMatchers(
                                "/swagger-ui.html",
                                "/swagger-ui/**",
                                "/v3/api-docs/**",
                                "/*/v3/api-docs/**"
                        ).permitAll()

                        // 3. Santé de la Gateway
                        .pathMatchers("/actuator/health").permitAll()

                        // 4. Gestion des restaurants et produits
                        // RESTAURATEUR ou ADMIN
                        .pathMatchers(
                                HttpMethod.POST,
                                "/restaurants/**",
                                "/produits/**"
                        ).hasAnyRole("RESTAURATEUR", "ADMIN")

                        .pathMatchers(
                                HttpMethod.PUT,
                                "/restaurants/**",
                                "/produits/**"
                        ).hasAnyRole("RESTAURATEUR", "ADMIN")

                        .pathMatchers(
                                HttpMethod.DELETE,
                                "/restaurants/**",
                                "/produits/**"
                        ).hasAnyRole("RESTAURATEUR", "ADMIN")

                        // 5. Toutes les autres routes nécessitent un JWT valide
                        .anyExchange().authenticated()
                )

                // Validation des JWT Keycloak
                .oauth2ResourceServer(oauth -> oauth
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(keycloakRolesConverter()))
                )

                .build();
    }

    // Conversion des rôles Keycloak en autorités Spring Security
    @Bean
    public Converter<Jwt, Mono<AbstractAuthenticationToken>> keycloakRolesConverter() {

        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();

        converter.setJwtGrantedAuthoritiesConverter(jwt -> {

            Map<String, Object> realmAccess = jwt.getClaim("realm_access");

            if (realmAccess == null || realmAccess.get("roles") == null) {
                return List.<GrantedAuthority>of();
            }

            @SuppressWarnings("unchecked")
            Collection<String> roles =
                    (Collection<String>) realmAccess.get("roles");

            return roles.stream()
                    .map(role -> (GrantedAuthority)
                            new SimpleGrantedAuthority("ROLE_" + role))
                    .toList();
        });

        return new ReactiveJwtAuthenticationConverterAdapter(converter);
    }
}