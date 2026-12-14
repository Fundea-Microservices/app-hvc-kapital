const API_URL = 'https://api-dev-hvc.fundea.org.gt/'

export const environment = {
    production: false,
    path: API_URL,
    apiPath: (API_URL) + 'dev',
    tokenCheckInterval: 5, // minutos
    diasAtrasMovimientos: 1,
};