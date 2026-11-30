export default {
  '/api/**': {
    target: process.env.DEMO_WALLET_API_URL || 'https://backend-wallet1.stg-pm4ml.libpss.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api(?=\/)/, ''),
  },
}
