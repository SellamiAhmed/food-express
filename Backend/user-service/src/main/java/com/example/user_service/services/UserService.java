package com.example.user_service.services;

import com.example.user_service.entities.Adresse;
import com.example.user_service.entities.Statut;
import com.example.user_service.entities.User;
import com.example.user_service.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional
public class UserService implements iUser {

    private final UserRepository userRepository;
    private final KeycloakProvisioningService keycloakProvisioningService;

    @Override
    public User registerUser(User user) {
        String username = (user.getUsername() != null && !user.getUsername().isBlank())
                ? user.getUsername().trim()
                : user.getEmail();
        String rawPassword = user.getPassword();

        if (user.getStatut() == null) {
            user.setStatut(Statut.Actif);
        }
        if (user.getDateInscription() == null) {
            user.setDateInscription(LocalDateTime.now());
        }

        User saved = addUser(user);

        if (rawPassword != null && !rawPassword.isBlank()) {
            try {
                keycloakProvisioningService.provisionUser(username, rawPassword, saved);
            } catch (Exception ex) {
                throw new IllegalStateException(
                        "Registration failed while provisioning user in Keycloak", ex);
            }
        }
        return saved;
    }

    @Override
    public User addUser(User user) {
        if (user.getDateInscription() == null) {
            user.setDateInscription(LocalDateTime.now());
        }
        linkAddresses(user);
        return userRepository.save(user);
    }

    @Override
    @Transactional(readOnly = true)
    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<User> getUserById(Long id) {
        return userRepository.findById(id);
    }

    @Override
    public User updateUser(User user) {
        if (user.getIduser() != null && !userRepository.existsById(user.getIduser())) {
            throw new IllegalArgumentException("User not found with id: " + user.getIduser());
        }
        linkAddresses(user);
        return userRepository.save(user);
    }

    @Override
    public void deleteUser(Long id) {
        userRepository.deleteById(id);
    }

    private void linkAddresses(User user) {
        if (user.getAdresses() != null) {
            for (Adresse adresse : user.getAdresses()) {
                adresse.setUser(user);
            }
        }
    }
}