import type { CapacitorConfig } from '@capacitor/cli'
const config: CapacitorConfig = {
  appId: 'com.whybook.study',
  appName: 'WhyBook',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  android: { adjustMarginsForEdgeToEdge: 'auto' },
  ios: { contentInset: 'never' },
}
export default config
