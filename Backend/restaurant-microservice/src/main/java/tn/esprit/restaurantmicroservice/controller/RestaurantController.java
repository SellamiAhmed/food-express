package tn.esprit.restaurantmicroservice.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import tn.esprit.restaurantmicroservice.dto.ProduitRequest;
import tn.esprit.restaurantmicroservice.dto.ProduitResponse;
import tn.esprit.restaurantmicroservice.dto.RestaurantRequest;
import tn.esprit.restaurantmicroservice.dto.RestaurantResponse;
import tn.esprit.restaurantmicroservice.service.ProduitService;
import tn.esprit.restaurantmicroservice.service.RestaurantService;

import java.net.URI;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/restaurants")
@Tag(name = "Restaurants", description = "Manage restaurants and their associated products")
public class RestaurantController {

    private final RestaurantService restaurantService;
    private final ProduitService produitService;

    public RestaurantController(RestaurantService restaurantService, ProduitService produitService) {
        this.restaurantService = restaurantService;
        this.produitService = produitService;
    }

    @GetMapping
    @Operation(summary = "List all restaurants for catalog browsing")
    @ApiResponse(responseCode = "200", description = "List of restaurants")
    public List<RestaurantResponse> findAll() {
        return restaurantService.findAll();
    }

    @GetMapping("/mine")
    @Operation(summary = "List restaurants owned by the authenticated restaurateur")
    @ApiResponse(responseCode = "200", description = "Owned restaurants")
    public List<RestaurantResponse> findMine(
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        Set<String> roles = parseRoles(rolesHeader);
        if (roles.contains("ADMIN") || roles.contains("OPERATIONS")) {
            return restaurantService.findAll();
        }
        String ownerKey = resolveOwnerKey(emailHeader, usernameHeader);
        if (ownerKey.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing authenticated user identity");
        }
        return restaurantService.findByOwner(ownerKey);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a restaurant by id")
    @ApiResponse(responseCode = "200", description = "Restaurant found")
    @ApiResponse(responseCode = "404", description = "Restaurant not found",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public RestaurantResponse findById(@Parameter(description = "Restaurant id", example = "1") @PathVariable Long id) {
        return restaurantService.findById(id);
    }

    @PostMapping
    @Operation(summary = "Create a restaurant", description = "Initial list of products can optionally be included in the body.")
    @ApiResponse(responseCode = "201", description = "Restaurant created")
    @ApiResponse(responseCode = "400", description = "Invalid input",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "Email already used",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public ResponseEntity<RestaurantResponse> create(
            @Valid @RequestBody RestaurantRequest request,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        Set<String> roles = parseRoles(rolesHeader);
        boolean allowed = roles.contains("ADMIN") || roles.contains("OPERATIONS")
                || roles.contains("RESTAURATEUR") || roles.contains("RESTAURANT");
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Restaurateur role required to create a restaurant");
        }

        String ownerKey = resolveOwnerKey(emailHeader, usernameHeader);
        RestaurantResponse created = restaurantService.create(request, ownerKey);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a restaurant")
    @ApiResponse(responseCode = "200", description = "Restaurant updated")
    @ApiResponse(responseCode = "400", description = "Invalid input",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "404", description = "Restaurant not found",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "Email already used",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public RestaurantResponse update(
            @Parameter(description = "Restaurant id", example = "1") @PathVariable Long id,
            @Valid @RequestBody RestaurantRequest request,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        assertCanManageRestaurant(id, emailHeader, usernameHeader, rolesHeader);
        return restaurantService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a restaurant", description = "Cascades and deletes all associated products.")
    @ApiResponse(responseCode = "204", description = "Restaurant deleted")
    @ApiResponse(responseCode = "404", description = "Restaurant not found",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public ResponseEntity<Void> delete(
            @Parameter(description = "Restaurant id", example = "1") @PathVariable Long id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        assertCanManageRestaurant(id, emailHeader, usernameHeader, rolesHeader);
        restaurantService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/produits")
    @Operation(summary = "List all products for a specific restaurant")
    @ApiResponse(responseCode = "200", description = "List of products")
    @ApiResponse(responseCode = "404", description = "Restaurant not found",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public List<ProduitResponse> findProduitsByRestaurant(@Parameter(description = "Restaurant id", example = "1") @PathVariable Long id) {
        return produitService.findByRestaurant(id);
    }

    @PostMapping("/{id}/produits")
    @Operation(summary = "Add a new product to a restaurant")
    @ApiResponse(responseCode = "200", description = "Product added")
    @ApiResponse(responseCode = "404", description = "Restaurant not found",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public RestaurantResponse addProduit(
            @Parameter(description = "Restaurant id", example = "1") @PathVariable Long id,
            @Valid @RequestBody ProduitRequest request,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        assertCanManageRestaurant(id, emailHeader, usernameHeader, rolesHeader);
        return restaurantService.addProduitToRestaurant(id, request);
    }

    @DeleteMapping("/{id}/produits/{produitId}")
    @Operation(summary = "Remove a product from a restaurant")
    @ApiResponse(responseCode = "200", description = "Product removed")
    @ApiResponse(responseCode = "404", description = "Restaurant or product not found",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    public RestaurantResponse removeProduit(
            @Parameter(description = "Restaurant id", example = "1") @PathVariable Long id,
            @Parameter(description = "Produit id", example = "1") @PathVariable Long produitId,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        assertCanManageRestaurant(id, emailHeader, usernameHeader, rolesHeader);
        return restaurantService.removeProduitFromRestaurant(id, produitId);
    }

    private void assertCanManageRestaurant(Long id, String emailHeader, String usernameHeader, String rolesHeader) {
        Set<String> roles = parseRoles(rolesHeader);
        if (roles.contains("ADMIN") || roles.contains("OPERATIONS")) {
            return;
        }
        String ownerKey = resolveOwnerKey(emailHeader, usernameHeader);
        if (ownerKey.isEmpty() || !restaurantService.isOwner(id, ownerKey)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this restaurant");
        }
    }

    private String resolveOwnerKey(String emailHeader, String usernameHeader) {
        String email = normalize(emailHeader);
        if (!email.isEmpty()) {
            return email;
        }
        return normalize(usernameHeader);
    }

    private Set<String> parseRoles(String rolesHeader) {
        if (rolesHeader == null || rolesHeader.isBlank()) {
            return Collections.emptySet();
        }
        return Arrays.stream(rolesHeader.split(","))
                .map(String::trim)
                .map(r -> r.toUpperCase(Locale.ROOT).replace("ROLE_", ""))
                .filter(r -> !r.isEmpty())
                .collect(Collectors.toSet());
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
}