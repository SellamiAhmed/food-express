package tn.zynix.gateway09.filter;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class UserHeadersFilter implements GlobalFilter, Ordered {

    public static final String HEADER_EMAIL = "X-User-Email";
    public static final String HEADER_USERNAME = "X-User-Username";
    public static final String HEADER_ROLES = "X-User-Roles";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        // Strip any client-supplied identity headers first so they cannot be spoofed
        ServerHttpRequest cleanRequest = exchange.getRequest().mutate()
                .headers(headers -> {
                    headers.remove(HEADER_EMAIL);
                    headers.remove(HEADER_USERNAME);
                    headers.remove(HEADER_ROLES);
                })
                .build();

        ServerWebExchange cleanExchange = exchange.mutate().request(cleanRequest).build();

        return ReactiveSecurityContextHolder.getContext()
                .map(SecurityContext::getAuthentication)
                .filter(auth -> auth != null && auth.isAuthenticated())
                .map(auth -> enrichExchange(cleanExchange, auth))
                .defaultIfEmpty(cleanExchange)
                .flatMap(chain::filter);
    }

    private ServerWebExchange enrichExchange(ServerWebExchange exchange, Authentication auth) {
        Jwt jwt = extractJwt(auth);
        if (jwt == null) {
            return exchange;
        }

        String email = Optional.ofNullable(jwt.getClaimAsString("email"))
                .map(String::trim)
                .orElse("");

        String username = Optional.ofNullable(jwt.getClaimAsString("preferred_username"))
                .map(String::trim)
                .orElse("");

        Set<String> roles = extractRoles(auth, jwt);
        String rolesHeader = String.join(",", roles);

        ServerHttpRequest mutatedRequest = exchange.getRequest().mutate()
                .headers(headers -> {
                    if (!email.isBlank()) {
                        headers.set(HEADER_EMAIL, email);
                    }
                    if (!username.isBlank()) {
                        headers.set(HEADER_USERNAME, username);
                    }
                    if (!rolesHeader.isBlank()) {
                        headers.set(HEADER_ROLES, rolesHeader);
                    }
                })
                .build();

        return exchange.mutate().request(mutatedRequest).build();
    }

    private Jwt extractJwt(Authentication auth) {
        if (auth instanceof JwtAuthenticationToken jwtAuth) {
            return jwtAuth.getToken();
        }
        if (auth.getPrincipal() instanceof Jwt jwt) {
            return jwt;
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    private Set<String> extractRoles(Authentication auth, Jwt jwt) {
        Set<String> roles = new LinkedHashSet<>();

        Map<String, Object> realmAccess = jwt.getClaim("realm_access");
        if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> realmRoles) {
            for (Object role : realmRoles) {
                if (role != null) {
                    String normalized = normalizeRole(String.valueOf(role));
                    if (!normalized.isEmpty()) {
                        roles.add(normalized);
                    }
                }
            }
        }

        if (auth.getAuthorities() != null) {
            for (GrantedAuthority authority : auth.getAuthorities()) {
                if (authority != null && authority.getAuthority() != null) {
                    String normalized = normalizeRole(authority.getAuthority());
                    if (!normalized.isEmpty()) {
                        roles.add(normalized);
                    }
                }
            }
        }

        return roles.stream().collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private String normalizeRole(String raw) {
        return raw.trim()
                .toUpperCase(Locale.ROOT)
                .replaceFirst("^ROLE_", "");
    }

    @Override
    public int getOrder() {
        // Run after Spring Security's authentication web filter so ReactiveSecurityContextHolder is populated
        return 0;
    }
}