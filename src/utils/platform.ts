export type Platform = 'apple' | 'android' | 'other';

export function isAppleMobile(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function devicePlatform(): Platform {
  if (isAppleMobile() || /Macintosh/.test(navigator.userAgent)) return 'apple';
  if (/Android/i.test(navigator.userAgent)) return 'android';
  return 'other';
}

/** Textos del desbloqueo biométrico con el nombre que usa cada sistema */
export interface BiometricTexts {
  /** Nombre de la función (Ajustes) */
  name: string;
  /** Complemento para frases: "desbloqueo con …" */
  with: string;
  /** Botón para lanzarlo */
  use: string;
  /** Mientras se espera al sistema */
  unlocking: string;
  /** Cuando el sistema exige un toque previo */
  tapToUnlock: string;
  /** Cuando el dispositivo no lo admite */
  unavailable: string;
  /** Icono a mostrar */
  icon: 'face' | 'fingerprint';
}

export function biometricTexts(platform: Platform = devicePlatform()): BiometricTexts {
  if (platform === 'apple') {
    return {
      name: 'Face ID / Touch ID',
      with: 'con Face ID / Touch ID',
      use: 'Usar Face ID / Touch ID',
      unlocking: 'Desbloqueando con Face ID…',
      tapToUnlock: 'Toca para desbloquear con Face ID',
      unavailable: 'No disponible aquí (requiere Face ID o Touch ID y la app por HTTPS)',
      icon: 'face',
    };
  }
  if (platform === 'android') {
    return {
      name: 'Huella / desbloqueo facial',
      with: 'con huella o cara',
      use: 'Usar huella o cara',
      unlocking: 'Desbloqueando con tu huella o cara…',
      tapToUnlock: 'Toca para desbloquear con tu huella o cara',
      unavailable: 'No disponible aquí (requiere huella o desbloqueo facial y la app por HTTPS)',
      icon: 'fingerprint',
    };
  }
  return {
    name: 'Desbloqueo biométrico',
    with: 'biométrico',
    use: 'Usar desbloqueo biométrico',
    unlocking: 'Desbloqueando…',
    tapToUnlock: 'Toca para desbloquear',
    unavailable: 'No disponible en este dispositivo (requiere biometría y la app por HTTPS)',
    icon: 'fingerprint',
  };
}

/** Dónde reactivar el permiso de notificaciones si se denegó */
export function notificationSettingsHint(platform: Platform = devicePlatform()): string {
  if (platform === 'apple') return 'Actívalo en la app Ajustes → Notificaciones → Mis Gastos.';
  if (platform === 'android') {
    return 'Actívalo en Ajustes del móvil → Aplicaciones → Mis Gastos → Notificaciones (o en los permisos del sitio en Chrome).';
  }
  return 'Actívalo en los permisos de notificaciones del navegador para esta página.';
}
