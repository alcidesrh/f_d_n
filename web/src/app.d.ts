declare global {
  namespace App {}
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean }
  }
}
export {}
