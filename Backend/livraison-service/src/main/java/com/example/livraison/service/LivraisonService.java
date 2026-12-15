package com.example.livraison.service;

import com.example.livraison.client.CommandeClient;
import com.example.livraison.config.LivraisonRabbitConfig.LivraisonEvent;
import com.example.livraison.config.LivraisonRabbitConfig.LivraisonNotification;
import com.example.livraison.entity.Livraison;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.StatutLivraison;
import com.example.livraison.repository.LivraisonRepository;
import com.example.livraison.repository.LivreurRepository;
import feign.FeignException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class LivraisonService {

    private final LivraisonRepository livraisonRepository;
    private final LivreurRepository livreurRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final CommandeClient commandeClient;

    public LivraisonService(
            LivraisonRepository livraisonRepository,
            LivreurRepository livreurRepository,
            ApplicationEventPublisher eventPublisher,
            CommandeClient commandeClient) {
        this.livraisonRepository = livraisonRepository;
        this.livreurRepository = livreurRepository;
        this.eventPublisher = eventPublisher;
        this.commandeClient = commandeClient;
    }

    public List<Livraison> getAllLivraisons() {
        return livraisonRepository.findAll();
    }

    public Livraison getLivraisonById(Long id) {
        return livraisonRepository.findById(id)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery not found: " + id));
    }

    @Transactional
    public Livraison creerLivraison(
            Long commandeId,
            String authorization,
            String email,
            String username,
            String roles) {

        if (livraisonRepository.existsByCommandeId(commandeId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "A delivery already exists for commande: " + commandeId);
        }

        verifierCommande(commandeId, authorization, email, username, roles);

        Livreur livreur = livreurRepository
                .findFirstByDisponibleTrueOrderByIdAsc()
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.CONFLICT, "No delivery driver is available"));

        Livraison livraison = new Livraison();
        livraison.setCommandeId(commandeId);
        livraison.setLivreur(livreur);
        livraison.setStatut(StatutLivraison.ASSIGNEE);
        livraison.setDateAffectation(LocalDateTime.now());

        livreur.setDisponible(false);
        livreurRepository.save(livreur);

        Livraison saved = livraisonRepository.save(livraison);
        publishNotification("livraison.assignee", saved);
        return saved;
    }

    @Transactional
    public Livraison demarrerLivraison(Long id) {
        Livraison livraison = getLivraisonById(id);

        if (livraison.getStatut() != StatutLivraison.ASSIGNEE) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Only assigned deliveries can be started. Current status: " + livraison.getStatut());
        }

        livraison.setStatut(StatutLivraison.EN_COURS);
        Livraison saved = livraisonRepository.save(livraison);
        publishNotification("livraison.demarree", saved);
        return saved;
    }

    @Transactional
    public Livraison terminerLivraison(Long id) {
        Livraison livraison = getLivraisonById(id);

        if (livraison.getStatut() != StatutLivraison.EN_COURS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only deliveries in progress can be completed. Current status: " + livraison.getStatut());
        }

        livraison.setStatut(StatutLivraison.LIVREE);
        livraison.setDateLivraison(LocalDateTime.now());

        Livreur livreur = livraison.getLivreur();
        if (livreur != null) {
            livreur.setDisponible(true);
            livreurRepository.save(livreur);
        }

        Livraison saved = livraisonRepository.save(livraison);
        publishNotification("livraison.terminee", saved);
        return saved;
    }

    private void verifierCommande(
            Long commandeId,
            String authorization,
            String email,
            String username,
            String roles) {
        boolean hasAuth = authorization != null && !authorization.isBlank();
        boolean hasIdentity = (email != null && !email.isBlank()) || (username != null && !username.isBlank());
        if (!hasAuth && !hasIdentity) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication credentials are required to verify the order");
        }

        try {
            commandeClient.getCommande(commandeId, authorization, email, username, roles);
        } catch (FeignException exception) {
            throw switch (exception.status()) {
                case 404 -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + commandeId);
                case 401 -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Commande rejected the credentials");
                case 403 -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Commande denied access to the order");
                default -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Commande is unavailable. Try again later.");
            };
        }
    }

    private void publishNotification(String routingKey, Livraison livraison) {
        Long livreurId = livraison.getLivreur() != null ? livraison.getLivreur().getId() : null;
        var event = new LivraisonEvent(
                livraison.getId(),
                livraison.getCommandeId(),
                livreurId,
                livraison.getStatut().name()
        );
        eventPublisher.publishEvent(new LivraisonNotification(routingKey, event));
    }
}