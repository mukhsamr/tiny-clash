import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.amrullah.tinyclash',
  appName: 'Tiny Clash',
  webDir: 'public',
  server: { hostname: 'tiny-clash.localhost' },
  plugins: { PushNotifications: { presentationOptions: ['alert'] } }
};

export default config;
