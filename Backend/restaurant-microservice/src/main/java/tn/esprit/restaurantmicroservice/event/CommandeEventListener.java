package tn.esprit.restaurantmicroservice.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;
import tn.esprit.restaurantmicroservice.config.RabbitMQConfig;

@Component
@ConditionalOnProperty(name = "foodexpress.rabbitmq.enabled", havingValue = "true")
public class CommandeEventListener {

    private static final Logger log = LoggerFactory.getLogger(CommandeEventListener.class);

    public record LigneEventDto(
            Long produitId,
            String nomProduit,
            Integer quantite,
            Double prixUnitaire
    ) {}

    public record CommandeEventDto(
            String type,
            Long commandeId,
            Long clientId,
            Long restaurantId,
            Double montantTotal,
            String modePaiement,
            String statut,
            String motif,
            List<LigneEventDto> lignes,
            LocalDateTime dateCreation
    ) {}

    @RabbitListener(queues = RabbitMQConfig.QUEUE_RESTAURANT_COMMANDE)
    public void onCommandeEvent(
            CommandeEventDto event,
            @Header(AmqpHeaders.RECEIVED_ROUTING_KEY) String routingKey
    ) {
        if (event == null) {
            log.warn("Received null CommandeEventDto for routingKey={}", routingKey);
            return;
        }

        log.info(
                "Received event [{}] (type={}) for commandeId={}, restaurantId={}, statut={}",
                routingKey,
                event.type(),
                event.commandeId(),
                event.restaurantId(),
                event.statut()
        );

        switch (routingKey) {
            case RabbitMQConfig.RK_COMMANDE_CREEE -> handleCommandeCreee(event);
            case RabbitMQConfig.RK_COMMANDE_CONFIRMEE -> handleCommandeConfirmee(event);
            case RabbitMQConfig.RK_COMMANDE_ANNULEE -> handleCommandeAnnulee(event);
            default -> log.warn("Unhandled routing key [{}] for commandeId={}", routingKey, event.commandeId());
        }
    }

    private void handleCommandeCreee(CommandeEventDto event) {
        log.debug("Handling commande.creee for commandeId={} with {} lines",
                event.commandeId(), event.lignes() != null ? event.lignes().size() : 0);
    }

    private void handleCommandeConfirmee(CommandeEventDto event) {
        log.debug("Handling commande.confirmee for commandeId={}", event.commandeId());
    }

    private void handleCommandeAnnulee(CommandeEventDto event) {
        log.debug("Handling commande.annulee for commandeId={}, motif={}", event.commandeId(), event.motif());
    }
}