package tn.zynix.paiement.event;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;
import tn.zynix.paiement.Model.Compensation;
import tn.zynix.paiement.Model.ModePaiement;
import tn.zynix.paiement.Model.Paiement;
import tn.zynix.paiement.Model.StatutPaiement;
import tn.zynix.paiement.Repository.PaiementRepository;
import tn.zynix.paiement.Service.CompensationService;

import java.time.LocalDateTime;
import java.util.Locale;

@Component
public class CommandeEventListener {

    private final PaiementRepository paiementRepository;
    private final CompensationService compensationService;

    public CommandeEventListener(
            PaiementRepository paiementRepository,
            CompensationService compensationService
    ) {
        this.paiementRepository = paiementRepository;
        this.compensationService = compensationService;
    }

    @RabbitListener(queues = "${app.rabbitmq.queue:paiement.commande.queue}")
    public void onCommandeEvent(
            CommandeEvent event,
            @Header(value = AmqpHeaders.RECEIVED_ROUTING_KEY, required = false) String routingKey
    ) {
        if (event == null || event.commandeId() == null) {
            return;
        }

        String key = routingKey != null ? routingKey : "";
        if (key.endsWith("confirmee")) {
            handleCommandeConfirmee(event);
        } else if (key.endsWith("annulee")) {
            handleCommandeAnnulee(event);
        }
    }

    private void handleCommandeConfirmee(CommandeEvent event) {
        if (paiementRepository.findByCommandeId(event.commandeId()).isPresent()) {
            return;
        }

        double montant = event.montant() != null ? event.montant() : 0.0;
        if (montant <= 0) {
            return;
        }

        Paiement paiement = new Paiement();
        paiement.setCommandeId(event.commandeId());
        paiement.setClientId(event.clientId());
        paiement.setMontant(montant);
        paiement.setType(resolveModePaiement(event.modePaiement()));
        paiement.setStatut(StatutPaiement.EN_ATTENTE);
        paiement.setDatePaiement(LocalDateTime.now());
        paiementRepository.save(paiement);
    }

    private void handleCommandeAnnulee(CommandeEvent event) {
        paiementRepository.findByCommandeId(event.commandeId()).ifPresent(paiement -> {
            if (paiement.getStatut() == StatutPaiement.REMBOURSE || paiement.getCompensation() != null) {
                return;
            }
            if (paiement.getStatut() == StatutPaiement.ACCEPTE || paiement.getStatut() == StatutPaiement.PAYE) {
                Compensation comp = new Compensation(
                        paiement.getMontant(),
                        "Annulation commande #" + event.commandeId(),
                        LocalDateTime.now()
                );
                compensationService.appliquerCompensationParCommande(event.commandeId(), comp);
            } else {
                paiement.setStatut(StatutPaiement.REFUSE);
                paiement.setDatePaiement(LocalDateTime.now());
                paiementRepository.save(paiement);
            }

        });
    }
    private ModePaiement resolveModePaiement(String rawMode) {
        if (rawMode == null || rawMode.isBlank()) {
            return ModePaiement.ESPECES;
        }
        try {
            return ModePaiement.valueOf(rawMode.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return ModePaiement.ESPECES;
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CommandeEvent(
            @JsonAlias({"id", "commandeId"}) Long commandeId,
            Long clientId,
            @JsonAlias({"montantTotal", "total", "montant"}) Double montant,
            @JsonAlias({"modePaiement", "type"}) String modePaiement,
            String statut
    ) {
    }
}