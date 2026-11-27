const isDevTunnel =
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('.use2.devtunnels.ms');

export const environment = {
  production: false,
  apiUrl: isDevTunnel
    ? 'https://2p4zkwwp-3000.use2.devtunnels.ms'
    : 'http://localhost:3000',
};
