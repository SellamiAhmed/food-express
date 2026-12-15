package tn.zynix.paiement.Config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitConfig {

    @Value("${app.rabbitmq.exchange:foodexpress.events}")
    private String exchangeName;

    @Value("${app.rabbitmq.queue:paiement.commande.queue}")
    private String queueName;

    @Value("${app.rabbitmq.routing-key-confirmee:commande.confirmee}")
    private String routingKeyConfirmee;

    @Value("${app.rabbitmq.routing-key-annulee:commande.annulee}")
    private String routingKeyAnnulee;

    @Bean
    public TopicExchange foodExpressExchange() {
        return new TopicExchange(exchangeName, true, false);
    }

    @Bean
    public Queue paiementCommandeQueue() {
        return QueueBuilder.durable(queueName).build();
    }

    @Bean
    public Binding bindingCommandeConfirmee(Queue paiementCommandeQueue, TopicExchange foodExpressExchange) {
        return BindingBuilder.bind(paiementCommandeQueue)
                .to(foodExpressExchange)
                .with(routingKeyConfirmee);
    }

    @Bean
    public Binding bindingCommandeAnnulee(Queue paiementCommandeQueue, TopicExchange foodExpressExchange) {
        return BindingBuilder.bind(paiementCommandeQueue)
                .to(foodExpressExchange)
                .with(routingKeyAnnulee);
    }

    @Bean
    public MessageConverter jsonMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }

    @Bean
    public RabbitTemplate rabbitTemplate(ConnectionFactory connectionFactory, MessageConverter jsonMessageConverter) {
        RabbitTemplate template = new RabbitTemplate(connectionFactory);
        template.setMessageConverter(jsonMessageConverter);
        return template;
    }
}