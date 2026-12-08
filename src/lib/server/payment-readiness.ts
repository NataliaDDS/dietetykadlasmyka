import { env, isDemo } from './env';

export function onlinePaymentsAvailable(): boolean {
  return (
    !isDemo() &&
    env('SHOP_STORAGE', 'mariadb') === 'sanity' &&
    env('SALES_ENABLED') === 'true' &&
    env('PAYMENT_PROVIDER', 'tpay') === 'tpay' &&
    ['production', 'sandbox'].includes(env('TPAY_ENVIRONMENT', 'production')) &&
    Boolean(
      env('TPAY_CLIENT_ID').trim() &&
      env('TPAY_CLIENT_SECRET').trim() &&
      env('TPAY_MERCHANT_ID').trim(),
    )
  );
}

// Physical orders can use cash on delivery while online payments are being prepared.
export function cashOnDeliveryAvailable() {
  return !isDemo() && env('COD_ENABLED', 'true') === 'true';
}
