import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../services/auth/auth.service';
import { AccesoService } from '../../../../services/auth/acceso.service';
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
  public accesoService = inject(AccesoService);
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
        localStorage.setItem('token', authData?.data.token || '');
        localStorage.setItem('usuario', JSON.stringify(authData?.data.user || {}));

        // Obtener accesos por rol y guardarlos en localStorage
        try {
          const rolId = authData?.data.user?.rolId || authData?.data.user?.rol?.id || '';
          if (rolId) {
            this.authService.setAccesosLoading(true);
            const accesosResp = await this.accesoService.getAccesosByRol(rolId);
            if (accesosResp?.data) {
              // Persistir y actualizar signal para que el menú lateral reaccione sin refresh
              localStorage.setItem('accesos', JSON.stringify(accesosResp.data));
              this.authService.updateAccesos(accesosResp.data);
            } else {
              // Asegurar que no haya datos obsoletos
              localStorage.removeItem('accesos');
              this.authService.updateAccesos([]);
            }
            this.authService.setAccesosLoading(false);
          } else {
            // Si no hay rol, limpiar accesos previos
            localStorage.removeItem('accesos');
            this.authService.updateAccesos([]);
            this.authService.setAccesosLoading(false);
          }
        } catch (_) {
          // En caso de error ya hay notificación desde el servicio; limpiar accesos
          localStorage.removeItem('accesos');
          this.authService.updateAccesos([]);
          this.authService.setAccesosLoading(false);
        }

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
