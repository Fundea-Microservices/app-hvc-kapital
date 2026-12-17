const API_URL = 'https://api-dev-hvc.fundea.org.gt/'

export const environment = {
    production: false,
    // Ambiente de ejecución: 'development' | 'testing' | 'production'.
    // Controla, entre otras cosas, el distintivo de ambiente en el login.
    envName: 'development',
    path: API_URL,
    apiPath: (API_URL) + 'dev',
    tokenCheckInterval: 5, // minutos
    diasAtrasMovimientos: 1,
    /** Activación del Frontend Dinámico: 'estatico' | 'hibrido' | 'dinamico'. */
    uiDinamica: {
        modo: 'hibrido' as 'estatico' | 'hibrido' | 'dinamico',
    },
};
