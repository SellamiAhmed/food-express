package com.thementalist.commande.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import java.util.Locale;

public enum ModePaiement {
    EN_LIGNE_SIMULE,
    ESPECES;

    @JsonCreator
    public static ModePaiement fromValue(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "CARTE", "CARD", "EN_LIGNE", "EN_LIGNE_SIMULE" -> EN_LIGNE_SIMULE;
            case "ESPECES", "CASH" -> ESPECES;
            default -> valueOf(normalized);
        };
    }
}