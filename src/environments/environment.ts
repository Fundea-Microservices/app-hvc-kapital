// En los pipelines de CD este archivo se regenera con los secrets del GitHub
// Environment correspondiente (ver deploy-frontend.yml), incluido envName.
const API_URL = 'https://api-dev-hvc.fundea.org.gt/'

export const environment = {
    production: true,
    // Ambiente de ejecución: 'development' | 'testing' | 'production'.
    // Localmente apunta al API de desarrollo, por eso se marca como tal.
    envName: 'development',
    path: API_URL,
    apiPath: (API_URL) + 'v1',
    tokenCheckInterval: 5,  // minutos
    diasAtrasMovimientos: 1,
    /** Activación del Frontend Dinámico: 'estatico' | 'hibrido' | 'dinamico'. */
    uiDinamica: {
        modo: 'hibrido' as 'estatico' | 'hibrido' | 'dinamico',
    },
};
