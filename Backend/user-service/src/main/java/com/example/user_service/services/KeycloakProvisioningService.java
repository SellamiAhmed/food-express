package com.example.user_service.services;

import com.example.user_service.entities.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.core.ParameterizedTypeReference;
import java.net.URI;
import java.util.List;
import java.util.Map;

@Service
public class KeycloakProvisioningService {

    private final RestClient restClient;
    private final String serverUrl;
    private final String realm;
    private final String clientId;
    private final String clientSecret;
    private record KeycloakUserSummary(String id) {}
    public KeycloakProvisioningService(
            @Value("${keycloak.admin.server-url:http://localhost:8090}") String serverUrl,
            @Value("${keycloak.admin.realm:foodexpress}") String realm,
            @Value("${keycloak.admin.client-id:user-service-admin}") String clientId,
            @Value("${keycloak.admin.client-secret:}") String clientSecret
    ) {
        String cleanedUrl = (serverUrl == null || serverUrl.isBlank())
                ? "http://localhost:8090"
                : serverUrl.trim().replaceAll("/+$", "");
        URI parsed = URI.create(cleanedUrl);
        if (parsed.getHost() == null) {
            throw new IllegalStateException("Keycloak admin URL has no host: " + cleanedUrl);
        }

        this.restClient = RestClient.create();
        this.serverUrl = cleanedUrl;
        this.realm = realm == null ? "foodexpress" : realm.trim();
        this.clientId = clientId == null ? "user-service-admin" : clientId.trim();
        this.clientSecret = clientSecret == null ? "" : clientSecret.trim();
    }

    public void provisionUser(String username, String rawPassword, User savedUser) {
        String adminToken = fetchAdminToken();
        String userId = createUser(adminToken, username, savedUser);
        resetPassword(adminToken, userId, rawPassword);
    }

    private String fetchAdminToken() {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "client_credentials");
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);

        URI tokenUri = URI.create(serverUrl + "/realms/" + realm + "/protocol/openid-connect/token");

        @SuppressWarnings("unchecked")
        Map<String, Object> body = restClient.post()
                .uri(tokenUri)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);

        if (body == null || !(body.get("access_token") instanceof String token) || token.isBlank()) {
            throw new IllegalStateException("Failed to obtain Keycloak admin access token");
        }
        return token;
    }

    private String createUser(String adminToken, String username, User savedUser) {
        Map<String, Object> payload = Map.of(
                "username", username,
                "email", savedUser.getEmail() != null ? savedUser.getEmail() : "",
                "firstName", savedUser.getPrenom() != null ? savedUser.getPrenom() : "",
                "lastName", savedUser.getNom() != null ? savedUser.getNom() : "",
                "enabled", true,
                "emailVerified", true
        );

        URI createUserUri = URI.create(serverUrl + "/admin/realms/" + realm + "/users");

        ResponseEntity<Void> response = restClient.post()
                .uri(createUserUri)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .toBodilessEntity();

        URI location = response.getHeaders().getLocation();
        if (location != null) {
            String path = location.getPath();
            return path.substring(path.lastIndexOf('/') + 1);
        }

        URI searchUserUri = URI.create(serverUrl + "/admin/realms/" + realm + "/users?username=" + username + "&exact=true");

        List<KeycloakUserSummary> users = restClient.get()
                .uri(searchUserUri)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                .retrieve()
                .body(new ParameterizedTypeReference<List<KeycloakUserSummary>>() {});

        if (users != null && !users.isEmpty() && users.get(0).id() != null) {
            return users.get(0).id();
        }
        throw new IllegalStateException("Keycloak user created but user ID could not be resolved");
    }

    private void resetPassword(String adminToken, String userId, String rawPassword) {
        Map<String, Object> credential = Map.of(
                "type", "password",
                "value", rawPassword,
                "temporary", false
        );

        URI resetPasswordUri = URI.create(serverUrl + "/admin/realms/" + realm + "/users/" + userId + "/reset-password");

        restClient.put()
                .uri(resetPasswordUri)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(credential)
                .retrieve()
                .toBodilessEntity();
    }

}