package com.example.user_service.controllers;

import com.example.user_service.entities.User;
import com.example.user_service.services.iAdresse;
import com.example.user_service.services.iUser;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/User")
@RequiredArgsConstructor
public class UserController {

    private final iUser userService;
    private final iAdresse adresseService;

    @PostMapping("/register")
    public ResponseEntity<User> registerUser(@RequestBody User user) {
        User created = userService.registerUser(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/ajouter")
    public ResponseEntity<User> ajouterUser(@RequestBody User user) {
        User created = userService.addUser(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/me")
    public ResponseEntity<User> getCurrentUser(
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader
    ) {
        String email = normalize(emailHeader);
        String username = normalize(usernameHeader);

        if (email.isEmpty() && username.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing authenticated user identity");
        }

        User matched = findMatchingUser(email, username);
        if (matched == null) {
            User provisioned = new User();
            provisioned.setEmail(email);
            provisioned.setUsername(username.isEmpty() ? email : username);
            matched = userService.addUser(provisioned);
        }

        return ResponseEntity.ok(matched);
    }

    @GetMapping("/afficherusertout")
    public ResponseEntity<List<User>> afficherTout(
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        if (!hasAdminRole(rolesHeader)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin role required to list all users");
        }
        return ResponseEntity.ok(userService.getAllUsers());
    }

    @GetMapping("/afficheruser/{id}")
    public ResponseEntity<User> afficherUserId(
            @PathVariable Long id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        User target = userService.getUserById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (!hasAdminRole(rolesHeader) && !isOwner(target, normalize(emailHeader), normalize(usernameHeader))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot access another user's profile");
        }

        return ResponseEntity.ok(target);
    }

    @PutMapping("/modifier")
    public ResponseEntity<User> modifierUser(
            @RequestBody User user,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        if (user.getIduser() == null) {
            return ResponseEntity.badRequest().build();
        }

        User existing = userService.getUserById(user.getIduser())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (!hasAdminRole(rolesHeader) && !isOwner(existing, normalize(emailHeader), normalize(usernameHeader))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot modify another user's profile");
        }

        return ResponseEntity.ok(userService.updateUser(user));
    }

    @DeleteMapping("/supprimer/{id}")
    public ResponseEntity<Void> supprimerUser(
            @PathVariable Long id,
            @RequestHeader(value = "X-User-Email", required = false) String emailHeader,
            @RequestHeader(value = "X-User-Username", required = false) String usernameHeader,
            @RequestHeader(value = "X-User-Roles", required = false) String rolesHeader
    ) {
        User existing = userService.getUserById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (!hasAdminRole(rolesHeader) && !isOwner(existing, normalize(emailHeader), normalize(usernameHeader))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot delete another user's profile");
        }

        userService.deleteUser(id);
        return ResponseEntity.noContent().build();
    }

    private User findMatchingUser(String email, String username) {
        return userService.getAllUsers().stream()
                .filter(u -> (!email.isEmpty() && email.equals(normalize(u.getEmail())))
                        || (!username.isEmpty() && username.equals(normalize(u.getUsername()))))
                .findFirst()
                .orElse(null);
    }

    private boolean isOwner(User user, String email, String username) {
        String userEmail = normalize(user.getEmail());
        String userName = normalize(user.getUsername());
        return (!email.isEmpty() && email.equals(userEmail))
                || (!username.isEmpty() && username.equals(userName));
    }

    private boolean hasAdminRole(String rolesHeader) {
        Set<String> roles = parseRoles(rolesHeader);
        return roles.contains("ADMIN") || roles.contains("OPERATIONS");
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