package com.example.livraison.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Declarables;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.support.converter.JacksonJsonMessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Configuration(proxyBeanMethods = false)
public class LivraisonRabbitConfig {

    private static final Logger log = LoggerFactory.getLogger(LivraisonRabbitConfig.class);
    public static final String EXCHANGE = "foodexpress.events";
    public static final String NOTIFICATION_QUEUE = "livraison.notifications.queue";

    @Bean
    Declarables livraisonNotificationTopology() {
        var exchange = new TopicExchange(EXCHANGE, true, false);
        var queue = QueueBuilder.durable(NOTIFICATION_QUEUE).build();
        return new Declarables(
                exchange,
                queue,
                BindingBuilder.bind(queue).to(exchange).with("livraison.assignee"),
                BindingBuilder.bind(queue).to(exchange).with("livraison.demarree"),
                BindingBuilder.bind(queue).to(exchange).with("livraison.terminee")
        );
    }

    @Bean
    JacksonJsonMessageConverter livraisonMessageConverter() {
        return new JacksonJsonMessageConverter();
    }

    @Bean
    LivraisonEventPublisher livraisonEventPublisher(RabbitTemplate rabbitTemplate) {
        return new LivraisonEventPublisher(rabbitTemplate);
    }

    @RabbitListener(queues = NOTIFICATION_QUEUE)
    public void afficherNotification(LivraisonEvent event) {
        String action = switch (event.statut()) {
            case "LIVREE" -> "terminée";
            case "EN_COURS" -> "démarrée";
            default -> "assignée";
        };
        log.info("[Notification] Livraison {} {} pour la commande {} (livreur {}).",
                event.livraisonId(), action, event.commandeId(), event.livreurId());
    }

    public record LivraisonEvent(Long livraisonId, Long commandeId, Long livreurId, String statut) {
    }

    public record LivraisonNotification(String routingKey, LivraisonEvent event) {
    }

    static class LivraisonEventPublisher {
        private final RabbitTemplate rabbitTemplate;

        LivraisonEventPublisher(RabbitTemplate rabbitTemplate) {
            this.rabbitTemplate = rabbitTemplate;
        }

        @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
        public void publish(LivraisonNotification notification) {
            try {
                rabbitTemplate.convertAndSend(EXCHANGE, notification.routingKey(), notification.event());
            } catch (AmqpException exception) {
                log.warn("Could not publish {} for delivery {}",
                        notification.routingKey(), notification.event().livraisonId(), exception);
            }
        }
    }
}