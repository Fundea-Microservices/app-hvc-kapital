const API_URL = 'https://api-dev-hvc.fundea.org.gt/'

export const environment = {
    production: false,
    path: API_URL,
    apiPath: (API_URL) + 'dev',
    tokenCheckInterval: 5, // minutos
    diasAtrasMovimientos: 1,
    /** Activación del Frontend Dinámico: 'estatico' | 'hibrido' | 'dinamico'. */
    uiDinamica: {
        modo: 'hibrido' as 'estatico' | 'hibrido' | 'dinamico',
    },
};