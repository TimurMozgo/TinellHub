import type { SavedOffer, UserData } from '@/types';

export const emptyUserData = (): UserData => ({
  savedOffers: [],
  transactions: [],
  dailyStats: [],
  settings: { notifications: true, haptics: true },
});

export const makeSavedOffer = (offerId: string): SavedOffer => ({
  offerId,
  savedAt: new Date().toISOString(),
  clicks: 0,
  conversions: 0,
  earned: 0,
});
