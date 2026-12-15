package tn.esprit.restaurantmicroservice.service;

import feign.FeignException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.restaurantmicroservice.Client.UtilisateurClient;
import tn.esprit.restaurantmicroservice.dto.ProduitRequest;
import tn.esprit.restaurantmicroservice.dto.RestaurantRequest;
import tn.esprit.restaurantmicroservice.dto.RestaurantResponse;
import tn.esprit.restaurantmicroservice.dto.UserSummaryDto;
import tn.esprit.restaurantmicroservice.entity.Produit;
import tn.esprit.restaurantmicroservice.entity.Restaurant;
import tn.esprit.restaurantmicroservice.exception.ConflictException;
import tn.esprit.restaurantmicroservice.exception.ResourceNotFoundException;
import tn.esprit.restaurantmicroservice.mapper.RestaurantMapper;
import tn.esprit.restaurantmicroservice.repository.RestaurantRepository;

import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class RestaurantService {

    private final RestaurantRepository restaurantRepository;
    private final ProduitService produitService;
    private final UtilisateurClient utilisateurClient;

    public RestaurantService(RestaurantRepository restaurantRepository,
                             ProduitService produitService,
                             UtilisateurClient utilisateurClient) {
        this.restaurantRepository = restaurantRepository;
        this.produitService = produitService;
        this.utilisateurClient = utilisateurClient;
    }

    @Transactional(readOnly = true)
    public List<RestaurantResponse> findAll() {
        return restaurantRepository.findAll().stream().map(RestaurantMapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<RestaurantResponse> findByOwner(String ownerKey) {
        String normalized = normalize(ownerKey);
        if (normalized.isEmpty()) {
            return List.of();
        }
        return restaurantRepository.findAll().stream()
                .filter(r -> matchesOwner(r, normalized))
                .map(RestaurantMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public RestaurantResponse findById(Long id) {
        return RestaurantMapper.toResponse(getRestaurant(id));
    }

    @Transactional(readOnly = true)
    public boolean isOwner(Long restaurantId, String ownerKey) {
        Restaurant restaurant = getRestaurant(restaurantId);
        String normalized = normalize(ownerKey);
        if (normalized.isEmpty()) {
            return false;
        }
        return matchesOwner(restaurant, normalized);
    }

    public RestaurantResponse create(RestaurantRequest request) {
        return create(request, null);
    }

    public RestaurantResponse create(RestaurantRequest request, String ownerKey) {
        if (restaurantRepository.existsByEmailIgnoreCase(request.email())) {
            throw new ConflictException("A restaurant with email " + request.email() + " already exists");
        }

        Long resolvedPartenaireId = request.partenaireId();
        if (resolvedPartenaireId == null && ownerKey != null && !ownerKey.isBlank()) {
            resolvedPartenaireId = resolveUserIdByKey(ownerKey);
        }

        verifyUserExists(resolvedPartenaireId);

        Restaurant entity = RestaurantMapper.toEntity(request);
        if (resolvedPartenaireId != null) {
            entity.setPartenaireId(resolvedPartenaireId);
        }

        Restaurant saved = restaurantRepository.save(entity);
        return RestaurantMapper.toResponse(saved);
    }

    public RestaurantResponse update(Long id, RestaurantRequest request) {
        Restaurant restaurant = getRestaurant(id);
        if (restaurantRepository.existsByEmailIgnoreCaseAndIdNot(request.email(), id)) {
            throw new ConflictException("A restaurant with email " + request.email() + " already exists");
        }
        verifyUserExists(request.partenaireId());

        restaurant.setNom(request.nom());
        restaurant.setEmail(request.email());
        restaurant.setAdresse(request.adresse());
        restaurant.setTelephone(request.telephone());
        if (request.statut() != null) {
            restaurant.setStatut(request.statut());
        }
        restaurant.setDescription(request.description());
        restaurant.setPartenaireId(request.partenaireId());

        return RestaurantMapper.toResponse(restaurantRepository.saveAndFlush(restaurant));
    }

    public void delete(Long id) {
        restaurantRepository.delete(getRestaurant(id));
    }

    public RestaurantResponse addProduitToRestaurant(Long restaurantId, ProduitRequest request) {
        Restaurant restaurant = getRestaurant(restaurantId);
        ProduitRequest boundRequest = new ProduitRequest(
                request.nom(),
                request.quantite(),
                request.description(),
                request.prix(),
                request.disponibilite(),
                restaurantId
        );
        produitService.create(boundRequest);
        return RestaurantMapper.toResponse(restaurantRepository.findById(restaurantId).orElseThrow());
    }

    public RestaurantResponse removeProduitFromRestaurant(Long restaurantId, Long produitId) {
        Restaurant restaurant = getRestaurant(restaurantId);
        Produit produit = produitService.getProduit(produitId);

        if (!restaurantId.equals(produit.getRestaurant() != null ? produit.getRestaurant().getId() : null)) {
            throw new ConflictException("Produit " + produitId + " does not belong to restaurant " + restaurantId);
        }

        restaurant.removeProduit(produit);
        return RestaurantMapper.toResponse(restaurantRepository.saveAndFlush(restaurant));
    }

    private boolean matchesOwner(Restaurant restaurant, String normalizedOwnerKey) {
        if (restaurant.getEmail() != null && normalize(restaurant.getEmail()).equals(normalizedOwnerKey)) {
            return true;
        }
        Long partenaireId = restaurant.getPartenaireId();
        if (partenaireId == null) {
            return false;
        }
        if (normalizedOwnerKey.equals(String.valueOf(partenaireId))) {
            return true;
        }
        try {
            UserSummaryDto user = utilisateurClient.getUserById(partenaireId);
            return user != null && partenaireId.equals(user.iduser());
        } catch (FeignException ex) {
            return false;
        }
    }
    private Long resolveUserIdByKey(String ownerKey) {
        String normalized = normalize(ownerKey);
        if (normalized.isEmpty()) {
            return null;
        }
        try {
            return Long.valueOf(normalized);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private void verifyUserExists(Long partenaireId) {
        if (partenaireId == null) {
            return;
        }
        Long userId = partenaireId;
        try {
            UserSummaryDto user = utilisateurClient.getUserById(userId);
            if (user == null || user.iduser() == null) {
                throw new ResourceNotFoundException("User", userId);
            }
        } catch (FeignException.NotFound ex) {
            throw new ResourceNotFoundException("User", userId);
        } catch (FeignException ex) {
            throw new IllegalStateException("Unable to verify userId " + userId + " with user service", ex);
        }
    }

    private Restaurant getRestaurant(Long id) {
        return restaurantRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurant", id));
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
}