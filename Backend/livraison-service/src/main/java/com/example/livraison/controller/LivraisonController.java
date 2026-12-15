package com.example.livraison.controller;

import com.example.livraison.dto.LivraisonResponse;
import com.example.livraison.service.LivraisonService;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/livraisons")
public class LivraisonController {

    private final LivraisonService livraisonService;

    public LivraisonController(LivraisonService livraisonService) {
        this.livraisonService = livraisonService;
    }

    @GetMapping
    public ResponseEntity<List<LivraisonResponse>> getAll() {
        return ResponseEntity.ok(
                livraisonService.getAllLivraisons().stream()
                        .map(LivraisonResponse::from)
                        .toList());
    }

    @ApiResponse(responseCode = "200", description = "Delivery found")
    @ApiResponse(responseCode = "404", description = "Delivery not found",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/{id}")
    public ResponseEntity<LivraisonResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(
                LivraisonResponse.from(livraisonService.getLivraisonById(id)));
    }

    @ApiResponse(responseCode = "201", description = "Delivery assigned")
    @ApiResponse(responseCode = "404", description = "Order not found",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "401", description = "Commande rejected the credentials",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "403", description = "Commande denied access",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "Commande is unavailable",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "A delivery already exists for this order or no driver is available",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping("/commande/{commandeId}")
    public ResponseEntity<LivraisonResponse> creer(
            @PathVariable Long commandeId,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestHeader(value = "X-User-Email", required = false) String email,
            @RequestHeader(value = "X-User-Username", required = false) String username,
            @RequestHeader(value = "X-User-Roles", required = false) String roles) {

        LivraisonResponse livraison = LivraisonResponse.from(
                livraisonService.creerLivraison(commandeId, authorization, email, username, roles));

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(livraison);
    }

    @ApiResponse(responseCode = "200", description = "Delivery started")
    @ApiResponse(responseCode = "404", description = "Delivery not found",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "Delivery is not assigned",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @PatchMapping("/{id}/demarrer")
    public ResponseEntity<LivraisonResponse> demarrer(@PathVariable Long id) {
        return ResponseEntity.ok(LivraisonResponse.from(livraisonService.demarrerLivraison(id)));
    }

    @ApiResponse(responseCode = "200", description = "Delivery completed")
    @ApiResponse(responseCode = "404", description = "Delivery not found",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "409", description = "Delivery is not in progress",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @PatchMapping("/{id}/terminer")
    public ResponseEntity<LivraisonResponse> terminer(@PathVariable Long id) {
        return ResponseEntity.ok(
                LivraisonResponse.from(livraisonService.terminerLivraison(id)));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> handleDeliveryError(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }
}