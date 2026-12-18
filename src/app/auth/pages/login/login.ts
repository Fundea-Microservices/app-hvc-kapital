import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../services/auth/auth.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-login',
  imports: [RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class LoginComponent { 

  public authService = inject(AuthService);  
  // public userAliado = this.authService.getUserStorage();
  public router = inject(Router)

  /** Ambiente actual ('development' | 'testing' | 'production'); en producción no se muestra distintivo. */
  readonly envName: string = environment.envName;

  userName = signal('');
  password = signal('');

  /** Visibilidad del campo "Contraseña" (toggle ojo: oculto → password, visible → text) */
  showPassword = signal(false);

  errorObj = signal<{ message: string; code: number, isError: boolean }>({
    message: '',
    code: 0,
    isError: false
  });

  loading = signal(false);

  onSubmit(event: Event) {
    event.preventDefault();
    if (!this.loading()) {
      this.login();
    }
  }

  async login() {
    // Evitar múltiples envíos mientras está cargando
    if (this.loading()) return;

    if(this.userName().trim() === '' || this.password().trim() === '') {
      this.errorObj.set({
        message: 'Por favor ingrese usuario y contraseña.',
        code: 400,
        isError: true
      });
      return;
    }

    try {
      this.loading.set(true);
      this.errorObj.set({
        message: '',
        code: 0,
        isError: false
      })

      let authData = await  this.authService.login({ userName: this.userName(), password: this.password() })
      if(authData && authData.success) {
        // El token, el usuario y el menú web (mi-menu-web) ya se guardaron en
        // AuthService.login(). Aquí solo se navega al dashboard.
        this.errorObj.set({
          message: '',
          code: 0,
          isError: false
        });
        this.loading.set(false);
        this.router.navigate(['/dashboard']);
      } else {
        this.loading.set(false);
        this.errorObj.set({
          message: authData?.message || 'Login failed',
          code: 401,
          isError: true
        });
      }

    } catch (error: any) {
      this.loading.set(false);
      console.error('Login failed:', error);
      this.errorObj.set({
        message: error?.error?.message || 'No se pudo iniciar sesión. Inténtalo de nuevo.',
        code: 500,
        isError: true,
      });
    }
  }

}
