// Archivo para builds locales con --configuration=testing.
// En el pipeline (cd-testing.yml) environment.ts se regenera con los secrets
// del GitHub Environment "testing", así que este archivo no se usa allí.
const API_URL = 'https://api-dev-hvc.fundea.org.gt/'

export const environment = {
    production: true,
    // Ambiente de ejecución: 'development' | 'testing' | 'production'.
    envName: 'testing',
    path: API_URL,
    apiPath: (API_URL) + 'v1',
    tokenCheckInterval: 5, // minutos
    diasAtrasMovimientos: 1,
    /** Activación del Frontend Dinámico: 'estatico' | 'hibrido' | 'dinamico'. */
    uiDinamica: {
        modo: 'dinamico' as 'estatico' | 'hibrido' | 'dinamico',
    },
};
