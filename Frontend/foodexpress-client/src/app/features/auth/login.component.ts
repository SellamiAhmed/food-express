import { Component, OnInit, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { buildKeycloakTokenUrl } from '../../core/config/gateway.config';
import { AuthService } from '../../core/services/auth.service';
import { SessionStore } from '../../core/services/session.store';
import { ErrorBannerComponent } from '../../shared/components/error-banner.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ErrorBannerComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly session = inject(SessionStore);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly tokenEndpoint = computed(() =>
    buildKeycloakTokenUrl(this.session.keycloakUrl(), this.session.keycloakRealm())
  );

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.auth.clearAuthError();
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { username, password } = this.form.getRawValue();
    this.auth.login({ username, password }).subscribe({
      next: () => {
        const rawReturn = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/catalog';
        const safeReturn =
          rawReturn.startsWith('/') && !rawReturn.startsWith('//') && rawReturn !== '/'
            ? rawReturn
            : '/catalog';
        void this.router.navigateByUrl(safeReturn);
      },
      error: () => {
        // Error banner updates reactively via auth.authError()
      },
    });
  }
}
