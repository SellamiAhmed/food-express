package tn.zynix.gateway09.config;


import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.*;
import java.util.stream.Collectors;

public final class SecurityUtils {

    private SecurityUtils() {}

    public record AuthContext(
            String subject,
            String email,
            String username,
            Set<String> roles
    ) {
        public boolean hasRole(String role) {
            String target = role.toUpperCase().replace("ROLE_", "");
            return roles.contains(target);
        }

        public boolean isAdmin() {
            return hasRole("ADMIN") || hasRole("OPERATIONS");
        }

        public boolean isRestaurateur() {
            return hasRole("RESTAURATEUR") || hasRole("RESTAURANT");
        }

        public boolean isLivreur() {
            return hasRole("LIVREUR") || hasRole("COURIER");
        }
    }

    @SuppressWarnings("unchecked")
    public static AuthContext currentAuth() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof Jwt jwt)) {
            throw new SecurityException("Unauthenticated request");
        }

        String subject = jwt.getSubject();
        String email = Optional.ofNullable(jwt.getClaimAsString("email")).orElse("").trim().toLowerCase();
        String username = Optional.ofNullable(jwt.getClaimAsString("preferred_username")).orElse("").trim().toLowerCase();

        Set<String> roles = new HashSet<>();
        Map<String, Object> realmAccess = jwt.getClaim("realm_access");
        if (realmAccess != null && realmAccess.get("roles") instanceof Collection<?> realmRoles) {
            realmRoles.forEach(r -> roles.add(String.valueOf(r).toUpperCase().replace("ROLE_", "")));
        }

        return new AuthContext(subject, email, username, Collections.unmodifiableSet(roles));
    }
}