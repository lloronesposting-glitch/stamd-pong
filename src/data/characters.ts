import {StandCharacter, StandId} from '../types/game';

export const ABILITY_COOLDOWN_SECONDS = 20;

export const STAND_CHARACTERS: StandCharacter[] = [
  {
    id: 'star_platinum',
    name: 'Star Platinum',
    japaneseCallout: 'オラオラオラ!',
    romajiCallout: 'ORA ORA!',
    abilityName: 'Super Golpe Desviado',
    shortDesc: 'Golpea la pelota con potencia extrema y desviación repentina en pleno vuelo.',
    cooldownSeconds: 20,
    primaryColor: '#8B5CF6',
    secondaryColor: '#FBBF24',
    glowColor: 'rgba(139, 92, 246, 0.55)',
  },
  {
    id: 'the_world',
    name: 'The World',
    japaneseCallout: 'ザ・ワールド!',
    romajiCallout: 'TOKI WO TOMARE!',
    abilityName: 'Tiempo Detenido',
    shortDesc: 'Detiene el tiempo durante 3 segundos; solo tú puedes moverte y golpear.',
    cooldownSeconds: 20,
    primaryColor: '#F59E0B',
    secondaryColor: '#10B981',
    glowColor: 'rgba(245, 158, 11, 0.55)',
  },
  {
    id: 'king_crimson',
    name: 'King Crimson',
    japaneseCallout: 'キング・クリムゾン!',
    romajiCallout: 'EPITAPH!',
    abilityName: 'Bloqueo Automático',
    shortDesc: 'Gasta tu barra para bloquear automáticamente (puede hacer counter a todos los golpes de Ball Breaker).',
    cooldownSeconds: 20,
    primaryColor: '#E11D48',
    secondaryColor: '#F8FAFC',
    glowColor: 'rgba(225, 29, 72, 0.55)',
  },
  {
    id: 'ball_breaker',
    name: 'Ball Breaker',
    japaneseCallout: 'ボール・ブレイカー!',
    romajiCallout: 'GOLDEN SPIN!',
    abilityName: 'Bumerán x3',
    shortDesc: 'Regresa la pelota 3 veces al rival si está en su lado, o hacia ti si está en el tuyo.',
    cooldownSeconds: 20,
    primaryColor: '#10B981',
    secondaryColor: '#FDE047',
    glowColor: 'rgba(16, 185, 129, 0.55)',
  },
  {
    id: 'tusk_act_4',
    name: 'Tusk Act 4',
    japaneseCallout: 'チュミミーン!',
    romajiCallout: 'ACT 4!',
    abilityName: 'Rotación Lineal',
    shortDesc: 'Dispara la pelota a velocidad fulminante completamente en línea recta.',
    cooldownSeconds: 15,
    primaryColor: '#EC4899',
    secondaryColor: '#38BDF8',
    glowColor: 'rgba(236, 72, 153, 0.55)',
  },
  {
    id: 'crazy_diamond',
    name: 'Crazy Diamond',
    japaneseCallout: 'ドララララ!',
    romajiCallout: 'DORARARA!',
    abilityName: 'Muro de Refuerzo',
    shortDesc: 'Levanta un escudo cristalino que resiste 3 pelotazos o 15 segundos.',
    cooldownSeconds: 25,
    primaryColor: '#06B6D4',
    secondaryColor: '#FB7185',
    glowColor: 'rgba(6, 182, 212, 0.55)',
  },
];

export const STAND_BY_ID: Record<StandId, StandCharacter> = STAND_CHARACTERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StandId, StandCharacter>
);
